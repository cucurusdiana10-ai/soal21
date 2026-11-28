import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Activity,
  ShieldAlert,
  ShieldCheck,
  Lock,
  Unlock,
  RotateCcw,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Wifi,
  WifiOff,
  Clock,
  Eye,
  X,
  Loader2,
  Users,
  BookOpen
} from 'lucide-react';
import { supabase, ensureSupabaseSchemaSynced } from '../../lib/supabase';
import { useAuth } from '../../components/AuthProvider';
import {
  countAnsweredQuestions,
  normalizeAndMergeAnswers,
  resetLockedStudentByAdmin,
  resetStudentLoginByGuru
} from '../../lib/examMonitoring';

interface LockedStudentEntry {
  key: string;
  student: {
    id: string;
    name: string;
    username: string;
    status: string;
    is_exam_locked?: boolean;
    exam_locked_reason?: string | null;
    exam_locked_at?: string | null;
  };
  className: string;
  task: {
    id: string;
    title: string;
    subject_name?: string;
    guru_id?: string;
    guruName: string;
    className: string;
    totalQuestions: number;
  } | null;
  submission: any | null;
  answeredCount: number;
  violationCount: number;
  violationLogs: { time: string; reason: string }[];
  lockReason: string;
  lastActiveText: string;
}

interface ConfirmResetModalState {
  mode: 'single_locked' | 'bulk_locked' | 'single_task' | 'bulk_task_troubled';
  title: string;
  description: string;
  entry?: LockedStudentEntry;
  taskItem?: any;
}

export default function AdminExamMonitoring() {
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<'locked' | 'by_exam'>('locked');
  const [loadingOverview, setLoadingOverview] = useState<boolean>(true);
  const [loadingExamRows, setLoadingExamRows] = useState<boolean>(false);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date>(new Date());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Cross-guru locked & overview states
  const [lockedEntries, setLockedEntries] = useState<LockedStudentEntry[]>([]);
  const [allTasks, setAllTasks] = useState<any[]>([]);
  const [overviewStats, setOverviewStats] = useState({
    lockedCount: 0,
    onlineCount: 0,
    networkIssueCount: 0,
    activeTasksCount: 0
  });

  // Filters for Tab 1 (Siswa Terkunci)
  const [lockedSearch, setLockedSearch] = useState('');
  const [lockedGuruFilter, setLockedGuruFilter] = useState('ALL');
  const [lockedClassFilter, setLockedClassFilter] = useState('ALL');

  // States for Tab 2 (Monitoring Per Ujian Guru)
  const [examGuruFilter, setExamGuruFilter] = useState('ALL');
  const [examClassFilter, setExamClassFilter] = useState('ALL');
  const [examSearch, setExamSearch] = useState('');
  const [selectedTask, setSelectedTask] = useState<any | null>(null);
  const [examMonitoringRows, setExamMonitoringRows] = useState<any[]>([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Action, Modal & Feedback states
  const [actionLoadingKey, setActionLoadingKey] = useState<string | null>(null);
  const [confirmModal, setConfirmModal] = useState<ConfirmResetModalState | null>(null);
  const [violationModalItem, setViolationModalItem] = useState<{
    studentName: string;
    username: string;
    taskTitle?: string;
    violationCount: number;
    lockReason?: string;
    logs: { time: string; reason: string }[];
  } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const realtimeDebounceRef = useRef<number | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    ensureSupabaseSchemaSynced().catch(() => {});
  }, []);

  const fetchOverviewAndLocked = useCallback(async (silent: boolean = false) => {
    if (!supabase) return;
    if (!silent) setLoadingOverview(true);

    try {
      const [tasksRes, lockedUsersRes, activeSubsRes, classStudentsRes] = await Promise.all([
        supabase
          .from('tasks')
          .select('id, title, subject_name, class_id, guru_id, is_active, content, created_at, class:classes(id, name), guru:users!guru_id(id, name)')
          .order('created_at', { ascending: false }),
        supabase
          .from('users')
          .select('id, name, username, status, is_exam_locked, exam_locked_reason, exam_locked_at, active_session_token, last_login_at')
          .eq('role', 'siswa')
          .eq('is_exam_locked', true),
        supabase
          .from('task_submissions')
          .select('id, task_id, student_id, status, answers, violation_count, violation_logs, is_locked, session_token, started_at, last_active_at, updated_at, created_at, feedback')
          .or('is_locked.eq.true,status.eq.in_progress'),
        supabase
          .from('class_students')
          .select('student_id, class:classes(id, name)')
      ]);

      const tasksList = tasksRes.data || [];
      setAllTasks(tasksList);

      const taskMap = new Map<string, any>();
      tasksList.forEach((t: any) => taskMap.set(t.id, t));

      const studentClassMap = new Map<string, string>();
      (classStudentsRes.data || []).forEach((cs: any) => {
        if (cs.class?.name) studentClassMap.set(cs.student_id, cs.class.name);
      });

      const lockedUserMap = new Map<string, any>();
      (lockedUsersRes.data || []).forEach((u: any) => lockedUserMap.set(u.id, u));

      // Fetch student details for any active/locked submissions whose student isn't already in lockedUsersRes
      const activeSubs = activeSubsRes.data || [];
      const missingStudentIds = Array.from(
        new Set(
          activeSubs
            .map((s: any) => s.student_id)
            .filter((id: string) => id && !lockedUserMap.has(id))
        )
      );

      const extraStudentsMap = new Map<string, any>();
      if (missingStudentIds.length > 0) {
        for (let i = 0; i < missingStudentIds.length; i += 200) {
          const chunk = missingStudentIds.slice(i, i + 200);
          const { data: stRows } = await supabase
            .from('users')
            .select('id, name, username, status, is_exam_locked, exam_locked_reason, exam_locked_at, active_session_token, last_login_at')
            .in('id', chunk);
          (stRows || []).forEach((u: any) => extraStudentsMap.set(u.id, u));
        }
      }

      const getStudent = (id: string) => lockedUserMap.get(id) || extraStudentsMap.get(id) || null;

      const entries: LockedStudentEntry[] = [];
      const coveredStudentIds = new Set<string>();
      let onlineCount = 0;
      let networkIssueCount = 0;
      const currentNow = Date.now();

      activeSubs.forEach((sub: any) => {
        const st = getStudent(sub.student_id);
        if (!st) return;

        const isCompleted =
          sub.status === 'graded' || sub.status === 'submitted' || sub.status === 'completed';
        const violationCount = Number(sub.violation_count || 0);
        const isViolationLock = Boolean(st.is_exam_locked || violationCount >= 3);
        const isLocked = Boolean(sub.is_locked || (isViolationLock && !isCompleted));

        if (!isCompleted && !isLocked) {
          const lastActiveStr = sub.last_active_at || sub.updated_at || sub.created_at;
          const lastActiveMs = lastActiveStr ? new Date(lastActiveStr).getTime() : 0;
          const diffSec = lastActiveMs > 0 ? Math.max(0, Math.floor((currentNow - lastActiveMs) / 1000)) : 9999;
          if (diffSec <= 60) onlineCount += 1;
          else networkIssueCount += 1;
        }

        if (!isLocked) return;

        coveredStudentIds.add(st.id);
        const task = taskMap.get(sub.task_id) || null;
        const mergedAnswers = normalizeAndMergeAnswers(sub.answers, null);
        const answeredCount = countAnsweredQuestions(mergedAnswers);
        const totalQuestions = Array.isArray(task?.content) ? task.content.length : 0;
        const violationLogs = Array.isArray(sub.violation_logs) ? sub.violation_logs : [];
        const lastActiveStr = sub.last_active_at || sub.updated_at || sub.created_at || st.exam_locked_at;
        const lastActiveText = lastActiveStr
          ? new Date(lastActiveStr).toLocaleString('id-ID', {
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit'
            })
          : '-';

        const lockReason =
          st.exam_locked_reason ||
          (violationCount >= 3
            ? `Mencapai ${violationCount}x pelanggaran keluar tab/aplikasi`
            : 'Sesi ujian terkunci / kendala perangkat atau jaringan');

        entries.push({
          key: `sub_${sub.id}`,
          student: st,
          className: task?.class?.name || studentClassMap.get(st.id) || '-',
          task: task
            ? {
                id: task.id,
                title: task.title,
                subject_name: task.subject_name,
                guru_id: task.guru_id,
                guruName: task.guru?.name || 'Guru',
                className: task.class?.name || '-',
                totalQuestions
              }
            : null,
          submission: sub,
          answeredCount,
          violationCount,
          violationLogs,
          lockReason,
          lastActiveText
        });
      });

      // Also include any student whose account is locked (users.is_exam_locked = true)
      // even if they have no active/locked row in task_submissions
      lockedUserMap.forEach((st) => {
        if (coveredStudentIds.has(st.id)) return;
        const lockTime = st.exam_locked_at
          ? new Date(st.exam_locked_at).toLocaleString('id-ID', {
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit'
            })
          : '-';

        entries.push({
          key: `user_${st.id}`,
          student: st,
          className: studentClassMap.get(st.id) || '-',
          task: null,
          submission: null,
          answeredCount: 0,
          violationCount: 3,
          violationLogs: [],
          lockReason: st.exam_locked_reason || 'Akun ujian terkunci (3x pelanggaran)',
          lastActiveText: lockTime
        });
      });

      entries.sort((a, b) => a.className.localeCompare(b.className, 'id', { numeric: true }) || a.student.name.localeCompare(b.student.name, 'id'));

      setLockedEntries(entries);
      setOverviewStats({
        lockedCount: new Set(entries.map((e) => e.student.id)).size,
        onlineCount,
        networkIssueCount,
        activeTasksCount: tasksList.filter((t: any) => t.is_active !== false).length
      });

      if (tasksList.length > 0) {
        setSelectedTask((prev: any) => {
          if (!prev) return tasksList[0];
          return tasksList.find((t: any) => t.id === prev.id) || tasksList[0];
        });
      }

      setLastRefreshedAt(new Date());
    } finally {
      if (!silent) setLoadingOverview(false);
    }
  }, []);

  const fetchSelectedExamRows = useCallback(async (taskToLoad: any, silent: boolean = false) => {
    if (!taskToLoad || !supabase) return;
    if (!silent) setLoadingExamRows(true);

    try {
      const [{ data: classStudents }, { data: subs }] = await Promise.all([
        supabase
          .from('class_students')
          .select('student:users!student_id(id, name, username, status, active_session_token, last_login_at, is_exam_locked, exam_locked_reason)')
          .eq('class_id', taskToLoad.class_id),
        supabase
          .from('task_submissions')
          .select('id, task_id, student_id, status, answers, score, violation_count, violation_logs, is_locked, session_token, started_at, last_active_at, updated_at, created_at, feedback')
          .eq('task_id', taskToLoad.id)
      ]);

      const studentsList = (classStudents || []).map((cs: any) => cs.student).filter(Boolean);
      const subMap: Record<string, any> = {};
      (subs || []).forEach((s: any) => {
        subMap[s.student_id] = s;
      });

      const combined = studentsList.map((st: any) => ({
        student: st,
        submission: subMap[st.id] || null
      }));

      combined.sort((a: any, b: any) => (a.student.name || '').localeCompare(b.student.name || '', 'id'));
      setExamMonitoringRows(combined);
      setLastRefreshedAt(new Date());
    } finally {
      if (!silent) setLoadingExamRows(false);
    }
  }, []);

  useEffect(() => {
    fetchOverviewAndLocked(false);
  }, [fetchOverviewAndLocked]);

  useEffect(() => {
    if (activeTab === 'by_exam' && selectedTask) {
      fetchSelectedExamRows(selectedTask, false);
    }
  }, [activeTab, selectedTask, fetchSelectedExamRows]);

  // Auto-refresh & Realtime sync
  useEffect(() => {
    if (!supabase) return;

    let intervalId: number | undefined;
    if (autoRefresh) {
      intervalId = window.setInterval(() => {
        fetchOverviewAndLocked(true);
        if (activeTab === 'by_exam' && selectedTask) {
          fetchSelectedExamRows(selectedTask, true);
        }
      }, 20000);
    }

    const triggerDebouncedRefresh = () => {
      if (realtimeDebounceRef.current) clearTimeout(realtimeDebounceRef.current);
      realtimeDebounceRef.current = window.setTimeout(() => {
        fetchOverviewAndLocked(true);
        if (activeTab === 'by_exam' && selectedTask) {
          fetchSelectedExamRows(selectedTask, true);
        }
      }, 2000);
    };

    const channel = supabase
      .channel('admin_exam_monitoring_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'task_submissions' }, triggerDebouncedRefresh)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'users' }, triggerDebouncedRefresh)
      .subscribe();

    return () => {
      if (intervalId) clearInterval(intervalId);
      if (realtimeDebounceRef.current) clearTimeout(realtimeDebounceRef.current);
      supabase.removeChannel(channel);
    };
  }, [autoRefresh, activeTab, selectedTask, fetchOverviewAndLocked, fetchSelectedExamRows]);

  const getExamRowState = (item: any) => {
    const sub = item.submission;
    const st = item.student;
    const totalQuestions = Array.isArray(selectedTask?.content) ? selectedTask.content.length : 0;
    const answers = normalizeAndMergeAnswers(sub?.answers, null);
    const answeredCount = countAnsweredQuestions(answers);
    const progressPercent = totalQuestions > 0 ? Math.min(100, Math.round((answeredCount / totalQuestions) * 100)) : 0;

    if (!sub) {
      if (st?.is_exam_locked) {
        return {
          code: 'LOCKED' as const,
          label: 'Akun Terkunci (3x Pelanggaran)',
          isLocked: true,
          hasNetworkIssue: true,
          isOnline: false,
          isCompleted: false,
          isInProgress: false,
          answeredCount: 0,
          totalQuestions,
          progressPercent: 0,
          violationCount: 3,
          violationLogs: [],
          lastActiveText: 'Akun terkunci'
        };
      }
      return {
        code: 'NOT_STARTED' as const,
        label: 'Belum Mulai',
        isLocked: false,
        hasNetworkIssue: false,
        isOnline: false,
        isCompleted: false,
        isInProgress: false,
        answeredCount: 0,
        totalQuestions,
        progressPercent: 0,
        violationCount: 0,
        violationLogs: [],
        lastActiveText: 'Belum masuk ujian'
      };
    }

    const isCompleted = sub.status === 'graded' || sub.status === 'submitted' || sub.status === 'completed';
    const isInProgress = !isCompleted;
    const violationCount = Number(sub.violation_count || 0);
    const violationLogs = Array.isArray(sub.violation_logs) ? sub.violation_logs : [];
    const isLocked = Boolean(sub.is_locked || (isInProgress && (st?.is_exam_locked || violationCount >= 3)));

    const lastActiveStr = sub.last_active_at || sub.updated_at || sub.created_at;
    const lastActiveMs = lastActiveStr ? new Date(lastActiveStr).getTime() : 0;
    const diffSec = lastActiveMs > 0 ? Math.max(0, Math.floor((nowMs - lastActiveMs) / 1000)) : 9999;

    const isOnline = isInProgress && !isLocked && diffSec <= 60;
    const hasNetworkIssue = isInProgress && (isLocked || diffSec > 60);
    const lastActiveText =
      lastActiveMs > 0
        ? new Date(lastActiveMs).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB'
        : '-';

    if (isCompleted) {
      return {
        code: 'COMPLETED' as const,
        label: sub.status === 'graded' ? 'Selesai (Dinilai)' : 'Selesai (Menunggu Koreksi)',
        isLocked: false,
        hasNetworkIssue: false,
        isOnline: false,
        isCompleted: true,
        isInProgress: false,
        answeredCount,
        totalQuestions,
        progressPercent,
        violationCount,
        violationLogs,
        lastActiveText
      };
    }

    if (isLocked) {
      return {
        code: 'LOCKED' as const,
        label: st?.is_exam_locked || violationCount >= 3 ? 'Terkunci (3x Pelanggaran)' : 'Sesi Terkunci',
        isLocked: true,
        hasNetworkIssue: true,
        isOnline: false,
        isCompleted: false,
        isInProgress: true,
        answeredCount,
        totalQuestions,
        progressPercent,
        violationCount,
        violationLogs,
        lastActiveText
      };
    }

    if (hasNetworkIssue) {
      return {
        code: 'NETWORK_ISSUE' as const,
        label: 'Kendala Jaringan / Idle',
        isLocked: false,
        hasNetworkIssue: true,
        isOnline: false,
        isCompleted: false,
        isInProgress: true,
        answeredCount,
        totalQuestions,
        progressPercent,
        violationCount,
        violationLogs,
        lastActiveText
      };
    }

    return {
      code: 'IN_PROGRESS' as const,
      label: 'Sedang Mengerjakan • Online',
      isLocked: false,
      hasNetworkIssue: false,
      isOnline: true,
      isCompleted: false,
      isInProgress: true,
      answeredCount,
      totalQuestions,
      progressPercent,
      violationCount,
      violationLogs,
      lastActiveText
    };
  };

  // Distinct filters
  const lockedGuruOptions = useMemo(() => {
    const names = Array.from(
      new Set(lockedEntries.map((e) => e.task?.guruName).filter(Boolean) as string[])
    );
    return names.sort((a, b) => a.localeCompare(b, 'id'));
  }, [lockedEntries]);

  const lockedClassOptions = useMemo(() => {
    const names = Array.from(
      new Set(lockedEntries.map((e) => e.className).filter((c) => c && c !== '-'))
    );
    return names.sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  }, [lockedEntries]);

  const filteredLockedEntries = useMemo(() => {
    const q = lockedSearch.trim().toLowerCase();
    return lockedEntries.filter((entry) => {
      if (lockedGuruFilter !== 'ALL' && (entry.task?.guruName || '') !== lockedGuruFilter) return false;
      if (lockedClassFilter !== 'ALL' && entry.className !== lockedClassFilter) return false;
      if (!q) return true;
      return (
        entry.student.name.toLowerCase().includes(q) ||
        entry.student.username.toLowerCase().includes(q) ||
        entry.className.toLowerCase().includes(q) ||
        (entry.task?.title || '').toLowerCase().includes(q) ||
        (entry.task?.guruName || '').toLowerCase().includes(q)
      );
    });
  }, [lockedEntries, lockedSearch, lockedGuruFilter, lockedClassFilter]);

  const allGuruOptions = useMemo(() => {
    const names = Array.from(
      new Set(allTasks.map((t: any) => t.guru?.name).filter(Boolean) as string[])
    );
    return names.sort((a, b) => a.localeCompare(b, 'id'));
  }, [allTasks]);

  const allClassOptions = useMemo(() => {
    const names = Array.from(
      new Set(allTasks.map((t: any) => t.class?.name).filter(Boolean) as string[])
    );
    return names.sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  }, [allTasks]);

  const filteredTasks = useMemo(() => {
    const q = examSearch.trim().toLowerCase();
    return allTasks.filter((t: any) => {
      if (examGuruFilter !== 'ALL' && (t.guru?.name || '') !== examGuruFilter) return false;
      if (examClassFilter !== 'ALL' && (t.class?.name || '') !== examClassFilter) return false;
      if (!q) return true;
      return (
        (t.title || '').toLowerCase().includes(q) ||
        (t.subject_name || '').toLowerCase().includes(q) ||
        (t.guru?.name || '').toLowerCase().includes(q) ||
        (t.class?.name || '').toLowerCase().includes(q)
      );
    });
  }, [allTasks, examGuruFilter, examClassFilter, examSearch]);

  const filteredExamRows = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return examMonitoringRows.filter((item) => {
      const state = getExamRowState(item);
      if (q) {
        const match =
          (item.student.name || '').toLowerCase().includes(q) ||
          (item.student.username || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      if (statusFilter === 'LOCKED') return state.isLocked;
      if (statusFilter === 'TROUBLED') return state.hasNetworkIssue;
      if (statusFilter === 'ONLINE') return state.isOnline;
      if (statusFilter === 'COMPLETED') return state.isCompleted;
      if (statusFilter === 'NOT_STARTED') return state.code === 'NOT_STARTED';
      return true;
    });
  }, [examMonitoringRows, studentSearch, statusFilter, nowMs, selectedTask]);

  const examStats = useMemo(() => {
    let locked = 0;
    let troubled = 0;
    let online = 0;
    let completed = 0;
    let notStarted = 0;
    examMonitoringRows.forEach((item) => {
      const s = getExamRowState(item);
      if (s.isLocked) locked += 1;
      if (s.hasNetworkIssue) troubled += 1;
      if (s.isOnline) online += 1;
      if (s.isCompleted) completed += 1;
      if (s.code === 'NOT_STARTED') notStarted += 1;
    });
    return { total: examMonitoringRows.length, locked, troubled, online, completed, notStarted };
  }, [examMonitoringRows, nowMs, selectedTask]);

  // Execute Confirmed Reset
  const executeConfirmedReset = async () => {
    if (!confirmModal || user?.role !== 'admin') return;

    setFeedback(null);
    const { mode, entry, taskItem } = confirmModal;

    try {
      if (mode === 'single_locked' && entry) {
        setActionLoadingKey(entry.key);
        const { answeredCount, error } = await resetLockedStudentByAdmin({
          studentId: entry.student.id,
          taskId: entry.task?.id || null,
          existingSubmission: entry.submission
        });
        if (error) throw error;

        setConfirmModal(null);
        await fetchOverviewAndLocked(true);
        if (activeTab === 'by_exam' && selectedTask) {
          await fetchSelectedExamRows(selectedTask, true);
        }
        setFeedback({
          type: 'success',
          message: `Kunci akun & sesi ujian "${entry.student.name}" (${entry.student.username}) berhasil direset oleh Admin. ${answeredCount} jawaban tetap tersimpan aman.`
        });
      } else if (mode === 'bulk_locked') {
        setActionLoadingKey('BULK_LOCKED');
        const targets = filteredLockedEntries;
        const uniqueStudents = new Set<string>();
        let totalReset = 0;

        for (const item of targets) {
          const res = await resetLockedStudentByAdmin({
            studentId: item.student.id,
            taskId: item.task?.id || null,
            existingSubmission: item.submission
          });
          if (!res.error) {
            totalReset += 1;
            uniqueStudents.add(item.student.id);
          }
        }

        setConfirmModal(null);
        await fetchOverviewAndLocked(true);
        if (activeTab === 'by_exam' && selectedTask) {
          await fetchSelectedExamRows(selectedTask, true);
        }
        setFeedback({
          type: 'success',
          message: `Berhasil mereset ${uniqueStudents.size} siswa terkunci (${totalReset} sesi ujian) tanpa menghilangkan jawaban yang sudah dikerjakan.`
        });
      } else if (mode === 'single_task' && taskItem && selectedTask) {
        setActionLoadingKey(`task_reset_${taskItem.student.id}`);
        const { answeredCount, error } = await resetStudentLoginByGuru({
          taskId: selectedTask.id,
          studentId: taskItem.student.id,
          existingSubmission: taskItem.submission,
          actorLabel: 'Admin'
        });
        if (error) throw error;

        setConfirmModal(null);
        await Promise.all([
          fetchOverviewAndLocked(true),
          fetchSelectedExamRows(selectedTask, true)
        ]);
        setFeedback({
          type: 'success',
          message: `Reset login "${taskItem.student.name}" pada ujian "${selectedTask.title}" berhasil. ${answeredCount} jawaban tersimpan aman.`
        });
      } else if (mode === 'bulk_task_troubled' && selectedTask) {
        setActionLoadingKey('BULK_TASK_TROUBLED');
        const targets = examMonitoringRows.filter((item) => getExamRowState(item).hasNetworkIssue);
        let resetOk = 0;
        for (const item of targets) {
          const res = await resetStudentLoginByGuru({
            taskId: selectedTask.id,
            studentId: item.student.id,
            existingSubmission: item.submission,
            actorLabel: 'Admin'
          });
          if (!res.error) resetOk += 1;
        }

        setConfirmModal(null);
        await Promise.all([
          fetchOverviewAndLocked(true),
          fetchSelectedExamRows(selectedTask, true)
        ]);
        setFeedback({
          type: 'success',
          message: `Berhasil mereset ${resetOk} siswa terkunci / bermasalah pada ujian "${selectedTask.title}". Seluruh jawaban tetap aman.`
        });
      }
    } catch (err: any) {
      setConfirmModal(null);
      setFeedback({
        type: 'error',
        message: 'Gagal melakukan reset siswa: ' + (err?.message || 'Terjadi kesalahan.')
      });
    } finally {
      setActionLoadingKey(null);
    }
  };

  if (user?.role !== 'admin') {
    return (
      <div className="p-8 bg-red-50 border border-red-200 rounded-2xl text-red-800 text-sm font-medium">
        Akses ditolak. Halaman ini hanya tersedia untuk Administrator.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2.5">
            <span className="p-2 bg-blue-600 text-white rounded-xl shadow-xs">
              <Activity className="w-5 h-5" />
            </span>
            Monitoring Ujian &amp; Reset Siswa Terkunci
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Pantau status ujian lintas guru secara real-time dan buka kunci siswa yang terkena pelanggaran atau kendala sesi tanpa menghapus jawaban.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRefresh((prev) => !prev)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition cursor-pointer ${
              autoRefresh
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${autoRefresh ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}`} />
            Auto-Refresh 20d: {autoRefresh ? 'Aktif' : 'Nonaktif'}
          </button>

          <button
            type="button"
            onClick={() => {
              fetchOverviewAndLocked(false);
              if (activeTab === 'by_exam' && selectedTask) {
                fetchSelectedExamRows(selectedTask, false);
              }
            }}
            className="px-3.5 py-2 bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingOverview || loadingExamRows ? 'animate-spin text-blue-600' : ''}`} />
            Muat Ulang ({lastRefreshedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })})
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-sm ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            )}
            <span className="font-medium">{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className={`p-4 rounded-2xl border shadow-xs flex items-center gap-3.5 ${overviewStats.lockedCount > 0 ? 'bg-red-50 border-red-200' : 'bg-white border-gray-200'}`}>
          <div className={`p-3 rounded-xl shrink-0 ${overviewStats.lockedCount > 0 ? 'bg-red-600 text-white' : 'bg-gray-100 text-gray-500'}`}>
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-500">Siswa Terkunci</p>
            <p className={`text-2xl font-black ${overviewStats.lockedCount > 0 ? 'text-red-700' : 'text-gray-900'}`}>
              {overviewStats.lockedCount}
            </p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-emerald-50 text-emerald-600 shrink-0">
            <Wifi className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-500">Sedang Ujian Online</p>
            <p className="text-2xl font-black text-gray-900">{overviewStats.onlineCount}</p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-amber-50 text-amber-600 shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-500">Kendala / Idle</p>
            <p className="text-2xl font-black text-gray-900">{overviewStats.networkIssueCount}</p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-xs flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-blue-50 text-blue-600 shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-500">Ujian Aktif Guru</p>
            <p className="text-2xl font-black text-gray-900">{overviewStats.activeTasksCount}</p>
          </div>
        </div>
      </div>

      {/* Mode Switcher Tabs */}
      <div className="bg-white p-1.5 rounded-2xl border border-gray-200 shadow-xs inline-flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('locked')}
          className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition cursor-pointer ${
            activeTab === 'locked'
              ? 'bg-red-600 text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          Siswa Terkunci (Lintas Guru)
          {lockedEntries.length > 0 && (
            <span className={`px-2 py-0.5 rounded-full text-xs font-black ${activeTab === 'locked' ? 'bg-white text-red-700' : 'bg-red-100 text-red-700'}`}>
              {lockedEntries.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('by_exam')}
          className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 transition cursor-pointer ${
            activeTab === 'by_exam'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
          }`}
        >
          <Users className="w-4 h-4" />
          Monitoring Per Ujian Guru ({allTasks.length})
        </button>
      </div>

      {/* TAB 1: LOCKED STUDENTS CROSS-TEACHER */}
      {activeTab === 'locked' && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-gray-100 bg-gray-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={lockedSearch}
                  onChange={(e) => setLockedSearch(e.target.value)}
                  placeholder="Cari nama siswa, NISN, ujian, atau guru..."
                  className="w-full pl-9 pr-3 py-2 bg-white border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                />
              </div>

              <select
                value={lockedClassFilter}
                onChange={(e) => setLockedClassFilter(e.target.value)}
                className="px-3 py-2 bg-white border border-gray-300 rounded-xl text-xs sm:text-sm font-semibold text-gray-700 outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="ALL">Semua Kelas</option>
                {lockedClassOptions.map((cls) => (
                  <option key={cls} value={cls}>
                    Kelas {cls}
                  </option>
                ))}
              </select>

              <select
                value={lockedGuruFilter}
                onChange={(e) => setLockedGuruFilter(e.target.value)}
                className="px-3 py-2 bg-white border border-gray-300 rounded-xl text-xs sm:text-sm font-semibold text-gray-700 outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="ALL">Semua Guru</option>
                {lockedGuruOptions.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            {filteredLockedEntries.length > 0 && (
              <button
                type="button"
                disabled={actionLoadingKey === 'BULK_LOCKED'}
                onClick={() =>
                  setConfirmModal({
                    mode: 'bulk_locked',
                    title: 'Reset Semua Siswa Terkunci?',
                    description: `Admin akan membuka kunci akun dan sesi ujian untuk ${filteredLockedEntries.length} entri siswa terkunci yang sedang tampil. Seluruh jawaban yang sudah dikerjakan siswa tetap tersimpan aman dan tidak akan hilang.`
                  })
                }
                className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition disabled:opacity-60 cursor-pointer shrink-0"
              >
                {actionLoadingKey === 'BULK_LOCKED' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Unlock className="w-4 h-4" />
                )}
                Reset Semua Terkunci ({filteredLockedEntries.length})
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-600 font-semibold border-b border-gray-200 text-xs uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Siswa &amp; Kelas</th>
                  <th className="px-5 py-3.5">Ujian &amp; Guru</th>
                  <th className="px-5 py-3.5">Status Kunci &amp; Pelanggaran</th>
                  <th className="px-5 py-3.5">Progres Tersimpan</th>
                  <th className="px-5 py-3.5 text-right">Aksi Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loadingOverview ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-14 text-center text-gray-500">
                      <div className="flex flex-col items-center gap-2">
                        <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
                        <span className="text-sm">Memeriksa data siswa terkunci...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredLockedEntries.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-14 text-center">
                      <div className="max-w-md mx-auto flex flex-col items-center">
                        <div className="w-14 h-14 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mb-3">
                          <ShieldCheck className="w-7 h-7" />
                        </div>
                        <p className="font-bold text-gray-900 text-base">Tidak Ada Siswa Terkunci</p>
                        <p className="text-xs text-gray-500 mt-1">
                          Seluruh akun dan sesi ujian siswa saat ini dalam keadaan normal. Anda juga dapat memantau detail tiap ujian di tab &ldquo;Monitoring Per Ujian Guru&rdquo;.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredLockedEntries.map((entry) => (
                    <tr key={entry.key} className="hover:bg-red-50/30 transition-colors">
                      <td className="px-5 py-4 align-top">
                        <div className="font-bold text-gray-900">{entry.student.name}</div>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <span className="text-xs font-mono bg-gray-100 text-gray-700 px-2 py-0.5 rounded">
                            {entry.student.username}
                          </span>
                          <span className="text-xs font-bold bg-blue-50 text-blue-700 px-2 py-0.5 rounded border border-blue-100">
                            {entry.className === '-' ? 'Tanpa Kelas' : `Kelas ${entry.className}`}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-4 align-top">
                        {entry.task ? (
                          <div>
                            <div className="font-semibold text-gray-900">{entry.task.title}</div>
                            <div className="text-xs text-gray-500 mt-0.5">
                              {entry.task.subject_name ? `${entry.task.subject_name} • ` : ''}
                              Guru: <span className="font-semibold text-gray-700">{entry.task.guruName}</span>
                            </div>
                          </div>
                        ) : (
                          <div>
                            <span className="text-xs font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                              Kunci Level Akun (Login)
                            </span>
                            <div className="text-xs text-gray-500 mt-1">
                              Terkunci pada {entry.lastActiveText}
                            </div>
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-4 align-top">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-100 text-red-800 text-xs font-bold">
                          <Lock className="w-3.5 h-3.5" />
                          Terkunci ({entry.violationCount}x Pelanggaran)
                        </div>
                        <p className="text-xs text-gray-600 mt-1.5 max-w-xs leading-relaxed">
                          {entry.lockReason}
                        </p>
                        {entry.violationLogs.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setViolationModalItem({
                                studentName: entry.student.name,
                                username: entry.student.username,
                                taskTitle: entry.task?.title,
                                violationCount: entry.violationCount,
                                lockReason: entry.lockReason,
                                logs: entry.violationLogs
                              })
                            }
                            className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:text-blue-900 underline cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Lihat {entry.violationLogs.length} Riwayat Pelanggaran
                          </button>
                        )}
                      </td>

                      <td className="px-5 py-4 align-top">
                        {entry.task ? (
                          <div>
                            <div className="text-xs font-bold text-gray-800">
                              {entry.answeredCount} / {entry.task.totalQuestions} soal terjawab
                            </div>
                            <div className="text-[11px] text-gray-500 mt-0.5">
                              Terakhir aktif: {entry.lastActiveText}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-500">Semua jawaban tersimpan aman</span>
                        )}
                      </td>

                      <td className="px-5 py-4 text-right align-top">
                        <button
                          type="button"
                          disabled={actionLoadingKey === entry.key}
                          onClick={() =>
                            setConfirmModal({
                              mode: 'single_locked',
                              title: `Reset & Buka Kunci "${entry.student.name}"?`,
                              description:
                                `Akun siswa (NISN: ${entry.student.username}) akan dibuka kembali dan hitungan pelanggaran akan direset ke 0.` +
                                (entry.task
                                  ? ` Sebanyak ${entry.answeredCount} jawaban pada "${entry.task.title}" tetap tersimpan utuh sehingga siswa bisa langsung melanjutkan ujian.`
                                  : ' Siswa dapat langsung login kembali dan melanjutkan ujian.'),
                              entry
                            })
                          }
                          className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition disabled:opacity-60 cursor-pointer"
                        >
                          {actionLoadingKey === entry.key ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RotateCcw className="w-3.5 h-3.5" />
                          )}
                          Reset &amp; Buka Kunci
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: BY TEACHER EXAM */}
      {activeTab === 'by_exam' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Panel: All Teachers' Exams */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-gray-100 bg-gray-50 space-y-2.5">
              <h2 className="text-sm font-bold text-gray-900">Daftar Ujian / Tugas Guru</h2>
              <div className="relative">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={examSearch}
                  onChange={(e) => setExamSearch(e.target.value)}
                  placeholder="Cari judul ujian, mapel, guru..."
                  className="w-full pl-9 pr-3 py-2 bg-white border border-gray-300 rounded-xl text-xs sm:text-sm outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={examGuruFilter}
                  onChange={(e) => setExamGuruFilter(e.target.value)}
                  className="px-2.5 py-1.5 bg-white border border-gray-300 rounded-xl text-xs font-semibold text-gray-700 outline-none"
                >
                  <option value="ALL">Semua Guru</option>
                  {allGuruOptions.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                <select
                  value={examClassFilter}
                  onChange={(e) => setExamClassFilter(e.target.value)}
                  className="px-2.5 py-1.5 bg-white border border-gray-300 rounded-xl text-xs font-semibold text-gray-700 outline-none"
                >
                  <option value="ALL">Semua Kelas</option>
                  {allClassOptions.map((c) => (
                    <option key={c} value={c}>
                      Kelas {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="divide-y divide-gray-100 max-h-[540px] overflow-y-auto">
              {filteredTasks.length === 0 ? (
                <div className="p-8 text-center text-xs text-gray-500">
                  Tidak ada paket ujian yang cocok dengan filter.
                </div>
              ) : (
                filteredTasks.map((t: any) => {
                  const isSelected = selectedTask?.id === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTask(t)}
                      className={`w-full text-left p-4 transition cursor-pointer ${
                        isSelected ? 'bg-blue-50 border-l-4 border-l-blue-600' : 'hover:bg-gray-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold text-sm text-gray-900 line-clamp-2">{t.title}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${t.is_active === false ? 'bg-gray-100 text-gray-600' : 'bg-emerald-100 text-emerald-700'}`}>
                          {t.is_active === false ? 'Nonaktif' : 'Aktif'}
                        </span>
                      </div>
                      <div className="text-xs text-gray-600 mt-1">
                        {t.subject_name || 'Mapel'} • Kelas {t.class?.name || '-'}
                      </div>
                      <div className="text-[11px] text-gray-500 mt-0.5">
                        Guru: <span className="font-semibold text-gray-700">{t.guru?.name || '-'}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Panel: Student Monitoring Table for Selected Exam */}
          <div className="lg:col-span-8 bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            {!selectedTask ? (
              <div className="p-12 text-center text-sm text-gray-500">
                Pilih salah satu ujian guru di sebelah kiri untuk memantau siswa dan melakukan reset login.
              </div>
            ) : (
              <>
                <div className="p-4 sm:p-5 border-b border-gray-100 bg-gray-50 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-gray-900 text-base">{selectedTask.title}</h3>
                      <p className="text-xs text-gray-500 mt-0.5">
                        Kelas {selectedTask.class?.name || '-'} • Guru: {selectedTask.guru?.name || '-'} • {Array.isArray(selectedTask.content) ? selectedTask.content.length : 0} Soal
                      </p>
                    </div>

                    {examStats.troubled > 0 && (
                      <button
                        type="button"
                        disabled={actionLoadingKey === 'BULK_TASK_TROUBLED'}
                        onClick={() =>
                          setConfirmModal({
                            mode: 'bulk_task_troubled',
                            title: `Reset ${examStats.troubled} Siswa Terkunci / Bermasalah?`,
                            description: `Seluruh siswa yang terkunci atau terkendala sesi pada ujian "${selectedTask.title}" akan direset loginnya tanpa menghapus jawaban yang sudah tersimpan.`
                          })
                        }
                        className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset Semua Bermasalah ({examStats.troubled})
                      </button>
                    )}
                  </div>

                  {/* Mini Stats & Filters */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-red-100 text-red-800 font-bold">
                      Terkunci: {examStats.locked}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-bold">
                      Online: {examStats.online}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 font-bold">
                      Kendala/Terkunci: {examStats.troubled}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-blue-100 text-blue-800 font-bold">
                      Selesai: {examStats.completed}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-gray-200 text-gray-700 font-bold">
                      Belum Mulai: {examStats.notStarted}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={studentSearch}
                        onChange={(e) => setStudentSearch(e.target.value)}
                        placeholder="Cari nama atau NISN siswa..."
                        className="w-full pl-9 pr-3 py-2 bg-white border border-gray-300 rounded-xl text-xs sm:text-sm outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="px-3 py-2 bg-white border border-gray-300 rounded-xl text-xs sm:text-sm font-semibold text-gray-700 outline-none"
                    >
                      <option value="ALL">Semua Status ({examStats.total})</option>
                      <option value="LOCKED">Terkunci ({examStats.locked})</option>
                      <option value="TROUBLED">Terkunci / Kendala ({examStats.troubled})</option>
                      <option value="ONLINE">Online ({examStats.online})</option>
                      <option value="COMPLETED">Selesai ({examStats.completed})</option>
                      <option value="NOT_STARTED">Belum Mulai ({examStats.notStarted})</option>
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 text-gray-600 font-semibold border-b border-gray-200 text-xs uppercase">
                      <tr>
                        <th className="px-4 py-3">Siswa</th>
                        <th className="px-4 py-3">Status Ujian</th>
                        <th className="px-4 py-3">Progres</th>
                        <th className="px-4 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {loadingExamRows ? (
                        <tr>
                          <td colSpan={4} className="px-6 py-12 text-center text-gray-500">
                            <Loader2 className="w-6 h-6 text-blue-600 animate-spin mx-auto mb-2" />
                            <span className="text-xs">Memuat data monitoring ujian...</span>
                          </td>
                        </tr>
                      ) : filteredExamRows.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-6 py-10 text-center text-xs text-gray-500">
                            Tidak ada siswa yang sesuai dengan filter saat ini.
                          </td>
                        </tr>
                      ) : (
                        filteredExamRows.map((item) => {
                          const state = getExamRowState(item);
                          return (
                            <tr key={item.student.id} className={state.isLocked ? 'bg-red-50/40' : 'hover:bg-gray-50'}>
                              <td className="px-4 py-3.5">
                                <div className="font-bold text-gray-900">{item.student.name}</div>
                                <div className="text-xs font-mono text-gray-500">{item.student.username}</div>
                              </td>
                              <td className="px-4 py-3.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {state.isLocked ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 text-xs font-bold">
                                      <Lock className="w-3 h-3" /> {state.label}
                                    </span>
                                  ) : state.code === 'NETWORK_ISSUE' ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                                      <WifiOff className="w-3 h-3" /> {state.label}
                                    </span>
                                  ) : state.isOnline ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                                      <Wifi className="w-3 h-3" /> {state.label}
                                    </span>
                                  ) : state.isCompleted ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-xs font-bold">
                                      <CheckCircle2 className="w-3 h-3" /> {state.label}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs font-semibold">
                                      <Clock className="w-3 h-3" /> {state.label}
                                    </span>
                                  )}
                                </div>
                                {state.violationLogs.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setViolationModalItem({
                                        studentName: item.student.name,
                                        username: item.student.username,
                                        taskTitle: selectedTask.title,
                                        violationCount: state.violationCount,
                                        lockReason: item.student.exam_locked_reason,
                                        logs: state.violationLogs
                                      })
                                    }
                                    className="mt-1 text-[11px] font-bold text-blue-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Eye className="w-3 h-3" />
                                    {state.violationCount}x pelanggaran ({state.violationLogs.length} log)
                                  </button>
                                )}
                              </td>
                              <td className="px-4 py-3.5">
                                <div className="text-xs font-bold text-gray-800">
                                  {state.answeredCount} / {state.totalQuestions} soal ({state.progressPercent}%)
                                </div>
                                <div className="text-[11px] text-gray-500">{state.lastActiveText}</div>
                              </td>
                              <td className="px-4 py-3.5 text-right">
                                {!state.isCompleted && (state.isLocked || state.hasNetworkIssue || state.isInProgress) ? (
                                  <button
                                    type="button"
                                    disabled={actionLoadingKey === `task_reset_${item.student.id}`}
                                    onClick={() =>
                                      setConfirmModal({
                                        mode: 'single_task',
                                        title: `Reset Login "${item.student.name}"?`,
                                        description: `Kunci akun dan sesi ujian pada "${selectedTask.title}" akan dibuka kembali. ${state.answeredCount} jawaban yang sudah dikerjakan tetap tersimpan aman.`,
                                        taskItem: item
                                      })
                                    }
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                                      state.isLocked
                                        ? 'bg-red-600 hover:bg-red-700 text-white shadow-xs'
                                        : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-200'
                                    }`}
                                  >
                                    {actionLoadingKey === `task_reset_${item.student.id}` ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <RotateCcw className="w-3.5 h-3.5" />
                                    )}
                                    {state.isLocked ? 'Buka Kunci' : 'Reset Login'}
                                  </button>
                                ) : (
                                  <span className="text-xs text-gray-400">-</span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden border border-gray-200">
            <div className="p-5 border-b border-gray-100 bg-amber-50/70 flex items-center gap-3">
              <div className="p-2.5 bg-amber-500 text-white rounded-xl shrink-0">
                <Unlock className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-gray-900">{confirmModal.title}</h3>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm text-gray-600 leading-relaxed">{confirmModal.description}</p>
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Jawaban yang sudah dikerjakan siswa tidak akan terhapus dan hitungan pelanggaran akan dipulihkan menjadi 0.
                </span>
              </div>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={Boolean(actionLoadingKey)}
                  onClick={() => setConfirmModal(null)}
                  className="px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100 rounded-xl transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={Boolean(actionLoadingKey)}
                  onClick={executeConfirmedReset}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold rounded-xl transition flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {actionLoadingKey ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Memproses...
                    </>
                  ) : (
                    <>
                      <RotateCcw className="w-4 h-4" />
                      Ya, Reset Sekarang
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Violation Logs Modal */}
      {violationModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden border border-gray-200 flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between p-5 border-b border-gray-100 bg-red-50/70 shrink-0">
              <div>
                <h3 className="text-base font-bold text-gray-900">Riwayat Pelanggaran Ujian</h3>
                <p className="text-xs text-gray-600 mt-0.5">
                  {violationModalItem.studentName} ({violationModalItem.username})
                  {violationModalItem.taskTitle ? ` • ${violationModalItem.taskTitle}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViolationModalItem(null)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 overflow-y-auto">
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 font-semibold">
                Total Pelanggaran: {violationModalItem.violationCount}x
                {violationModalItem.lockReason ? ` — ${violationModalItem.lockReason}` : ''}
              </div>
              {violationModalItem.logs.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-6">Tidak ada rincian log tersimpan.</p>
              ) : (
                <div className="space-y-2">
                  {violationModalItem.logs.map((log, idx) => (
                    <div key={idx} className="p-3 bg-gray-50 border border-gray-200 rounded-xl text-xs">
                      <div className="font-bold text-gray-800">
                        Pelanggaran #{idx + 1} • {log.time ? new Date(log.time).toLocaleString('id-ID') : '-'}
                      </div>
                      <div className="text-gray-600 mt-1">{log.reason || 'Keluar dari jendela ujian'}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setViolationModalItem(null)}
                className="px-4 py-2 bg-gray-900 text-white text-xs font-bold rounded-xl hover:bg-gray-800"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
