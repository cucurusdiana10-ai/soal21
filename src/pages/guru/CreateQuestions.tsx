import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../components/AuthProvider';
import { supabase } from '../../lib/supabase';
import { 
  FileText, Sparkles, Loader2, Send, Trash2, Eye, X, CheckCircle2, 
  PlusCircle, Edit2, AlertCircle, Save, Check, ArrowUp, ArrowDown, 
  Copy, HelpCircle, BookOpen, Layers, Clock, AlertTriangle, Lock, Calendar,
  KeyRound, ShieldCheck, Download, Upload, Users, ListOrdered, Activity,
  Share2, ChevronDown, ChevronUp, RefreshCw, Percent, Image as ImageIcon
} from 'lucide-react';
import { generateQuestionsApi, formatAiErrorMessage, DifficultyBreakdown } from '../../lib/aiService';
import { generateTaskToken, getTokenTimeRemaining } from '../../lib/examToken';
import {
  downloadWordQuestionTemplate,
  extractWordFileWithImages,
  optimizeImageFileToDataUrl,
  parseQuestionsFromText,
  downloadPublishedTaskAsWord
} from '../../lib/wordQuestionHelper';

export default function CreateQuestions() {
  const { user } = useAuth();
  const [classes, setClasses] = useState<{ id: string; name: string }[]>([]);
  const [teacherSubjects, setTeacherSubjects] = useState<string[]>([]);
  const [materialTopics, setMaterialTopics] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [customTopic, setCustomTopic] = useState(false);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [autoPublish, setAutoPublish] = useState(false);
  
  // Waktu Diterbitkan ke Siswa States
  const [scheduleType, setScheduleType] = useState<'NOW' | 'SCHEDULED'>('NOW');
  const [scheduledAt, setScheduledAt] = useState<string>(() => {
    const d = new Date();
    d.setHours(d.getHours() + 1);
    d.setMinutes(0);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  
  const [form, setForm] = useState({
    class_id: '',
    subject_name: '',
    title: '',
    type: 'pg', // 'pg', 'essay', 'mixed'
    count: 5,
    optionCount: 5, // 3 (A-C), 4 (A-D), 5 (A-E)
    kkm: 75, // Kriteria Ketuntasan Minimal
    min_duration: 15, // Minimal durasi pengerjaan sebelum boleh mengumpulkan (menit)
    max_duration: 60, // Durasi maksimal pengerjaan / waktu mundur (menit)
    weight_pg: 70, // Bobot nilai Pilihan Ganda (%)
    weight_essay: 30 // Bobot nilai Esai (%)
  });

  const [difficultyConfig, setDifficultyConfig] = useState<DifficultyBreakdown>({
    mudah: { count: 2, points: 10 },
    sedang: { count: 2, points: 20 },
    sukar: { count: 1, points: 30 }
  });

  // Multi-select classes state (pilihan beberapa kelas)
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);

  // Import Soal Word Modal States
  const [showImportModal, setShowImportModal] = useState(false);
  const [importRawText, setImportRawText] = useState('');
  const [importImageMap, setImportImageMap] = useState<Record<string, string>>({});
  const [importingFile, setImportingFile] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [importMode, setImportMode] = useState<'replace' | 'append'>('replace');

  // Draft questions state - NOT saved to database until user publishes
  const [generatedQuestions, setGeneratedQuestions] = useState<any[] | null>(null);
  const [draftMetadata, setDraftMetadata] = useState<{
    class_id: string;
    class_ids: string[];
    subject_name: string;
    title: string;
    type: string;
    kkm: number;
    min_duration: number;
    max_duration: number;
    weight_pg: number;
    weight_essay: number;
  }>({
    class_id: '',
    class_ids: [],
    subject_name: '',
    title: '',
    type: 'pg',
    kkm: 75,
    min_duration: 15,
    max_duration: 60,
    weight_pg: 70,
    weight_essay: 30
  });

  const [editingQuestionIdx, setEditingQuestionIdx] = useState<number | null>(null);
  const [selectedTask, setSelectedTask] = useState<any | null>(null);
  const [editingExistingTask, setEditingExistingTask] = useState<any | null>(null);
  const [savingEditTask, setSavingEditTask] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [copiedTokenId, setCopiedTokenId] = useState<string | null>(null);

  // States for re-publishing/duplicating task to other classes
  const [republishTask, setRepublishTask] = useState<any | null>(null);
  const [republishClassIds, setRepublishClassIds] = useState<string[]>([]);
  const [republishTitle, setRepublishTitle] = useState<string>('');
  const [republishKkm, setRepublishKkm] = useState<number>(75);
  const [republishMinDuration, setRepublishMinDuration] = useState<number>(15);
  const [republishMaxDuration, setRepublishMaxDuration] = useState<number>(60);
  const [republishWeightPg, setRepublishWeightPg] = useState<number>(70);
  const [republishWeightEssay, setRepublishWeightEssay] = useState<number>(30);
  const [republishScheduleType, setRepublishScheduleType] = useState<'NOW' | 'SCHEDULED'>('NOW');
  const [republishScheduledAt, setRepublishScheduledAt] = useState<string>(() => {
    const d = new Date();
    d.setHours(d.getHours() + 1);
    d.setMinutes(0);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const [republishQuestions, setRepublishQuestions] = useState<any[]>([]);
  const [savingRepublish, setSavingRepublish] = useState<boolean>(false);
  const [showRepublishQuestionEditor, setShowRepublishQuestionEditor] = useState<boolean>(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleCopyToken = (taskId: string, token: string) => {
    navigator.clipboard?.writeText(token);
    setCopiedTokenId(taskId);
    setTimeout(() => {
      setCopiedTokenId(prev => (prev === taskId ? null : prev));
    }, 2000);
  };

  useEffect(() => {
    fetchClasses();
    fetchTeacherSubjects();
    fetchMaterialTopics();
    fetchTasks();
  }, [user]);

  async function fetchClasses() {
    const { data } = await supabase.from('classes').select('id, name').order('name');
    if (data) setClasses(data);
  }

  async function fetchTeacherSubjects() {
    if (!user) return;
    const { data } = await supabase
      .from('subjects')
      .select('name')
      .eq('guru_id', user.id);

    if (data && data.length > 0) {
      const parsed: string[] = [];
      data.forEach(s => {
        if (s.name) {
          s.name.split(',').forEach(item => {
            const trimmed = item.trim();
            if (trimmed && !parsed.includes(trimmed)) parsed.push(trimmed);
          });
        }
      });
      setTeacherSubjects(parsed);
      if (parsed.length > 0 && !form.subject_name) {
        setForm(prev => ({ ...prev, subject_name: parsed[0] }));
      }
    }
  }

  async function fetchMaterialTopics() {
    if (!user) return;
    const { data } = await supabase
      .from('teaching_materials')
      .select('id, topic, title, subject_name, grade')
      .eq('guru_id', user.id);

    if (data) setMaterialTopics(data);
  }

  async function fetchTasks() {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('tasks')
        .select('*')
        .eq('guru_id', user.id)
        .order('created_at', { ascending: false });
      
      if (!error && data) {
        const ownTasks = data.filter((t: any) => t.guru_id === user.id);
        setTasks(ownTasks);
      } else {
        setTasks([]);
      }
    } catch (err) {
      console.error('Error fetching tasks:', err);
      setTasks([]);
    }
  }

  const toggleSelectClass = (classId: string) => {
    setSelectedClassIds(prev => {
      const exists = prev.includes(classId);
      const next = exists ? prev.filter(id => id !== classId) : [...prev, classId];
      setForm(f => ({ ...f, class_id: next[0] || '' }));
      return next;
    });
  };

  const handleSelectAllClasses = () => {
    if (selectedClassIds.length === classes.length) {
      setSelectedClassIds([]);
      setForm(f => ({ ...f, class_id: '' }));
    } else {
      const allIds = classes.map(c => c.id);
      setSelectedClassIds(allIds);
      setForm(f => ({ ...f, class_id: 'ALL_GRADE' }));
    }
  };

  const toggleDraftClass = (classId: string) => {
    setDraftMetadata(prev => {
      const current = prev.class_ids || [];
      const exists = current.includes(classId);
      const next = exists ? current.filter(id => id !== classId) : [...current, classId];
      return {
        ...prev,
        class_ids: next,
        class_id: next.length === classes.length ? 'ALL_GRADE' : (next[0] || '')
      };
    });
  };

  const buildDefaultOptions = (numOpts: number = form.optionCount) => {
    const count = Math.min(5, Math.max(3, Number(numOpts) || 4));
    return Array.from({ length: count }, (_, i) => `Pilihan ${String.fromCharCode(65 + i)}`);
  };

  const normalizeOptionsCount = (options: any[], targetCount: number) => {
    const count = Math.min(5, Math.max(3, Number(targetCount) || 4));
    const base = Array.isArray(options) ? [...options] : [];
    while (base.length < count) {
      base.push(`Pilihan ${String.fromCharCode(65 + base.length)}`);
    }
    return base.slice(0, count);
  };

  const normalizeDifficultyValue = (
    raw: any,
    fallback: 'mudah' | 'sedang' | 'sukar' = 'sedang'
  ): 'mudah' | 'sedang' | 'sukar' => {
    const val = String(raw || '').trim().toLowerCase();
    if (val === 'mudah' || val === 'easy') return 'mudah';
    if (val === 'sedang' || val === 'medium') return 'sedang';
    if (val === 'sukar' || val === 'sulit' || val === 'hard') return 'sukar';
    return fallback;
  };

  const getDifficultyBadgeMeta = (raw: any) => {
    const level = normalizeDifficultyValue(raw, 'sedang');
    if (level === 'mudah') {
      return {
        level,
        label: 'Mudah',
        badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200'
      };
    }
    if (level === 'sukar') {
      return {
        level,
        label: 'Sukar (HOTS)',
        badgeClass: 'bg-rose-100 text-rose-800 border-rose-200'
      };
    }
    return {
      level,
      label: 'Sedang',
      badgeClass: 'bg-amber-100 text-amber-800 border-amber-200'
    };
  };

  const distributeCountToBreakdown = (
    total: number,
    prev: DifficultyBreakdown
  ): DifficultyBreakdown => {
    const safeTotal = Math.max(1, Math.min(50, Math.round(total)));
    const mudahCount = Math.round(safeTotal * 0.4);
    const sedangCount = Math.round(safeTotal * 0.4);
    const sukarCount = Math.max(0, safeTotal - mudahCount - sedangCount);
    return {
      mudah: { ...prev.mudah, count: mudahCount },
      sedang: { ...prev.sedang, count: sedangCount },
      sukar: { ...prev.sukar, count: sukarCount }
    };
  };

  const updateDifficultyTier = (
    tier: 'mudah' | 'sedang' | 'sukar',
    field: 'count' | 'points',
    rawVal: number
  ) => {
    if (field === 'count') {
      const nextVal = Math.max(0, Math.min(50, Math.round(rawVal || 0)));
      const next: DifficultyBreakdown = {
        ...difficultyConfig,
        [tier]: { ...difficultyConfig[tier], count: nextVal }
      };
      const totalTierCount = next.mudah.count + next.sedang.count + next.sukar.count;
      setDifficultyConfig(next);
      setForm(prev => ({ ...prev, count: Math.max(0, totalTierCount) }));
    } else {
      const nextPts = Math.max(1, Math.min(1000, Math.round(rawVal || 1)));
      setDifficultyConfig(prev => ({
        ...prev,
        [tier]: { ...prev[tier], points: nextPts }
      }));
    }
  };

  const handleGenerateQuestions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedClassIds.length === 0 || !form.subject_name || !form.title) {
      alert('Mohon pilih minimal 1 Target Kelas, Mata Pelajaran, dan Judul/Topik Soal!');
      return;
    }

    const totalTierCount =
      difficultyConfig.mudah.count + difficultyConfig.sedang.count + difficultyConfig.sukar.count;
    if (totalTierCount < 1) {
      alert('Minimal total jumlah soal dari kombinasi Mudah, Sedang, dan Sukar adalah 1 butir soal.');
      return;
    }

    setLoading(true);
    setGeneratedQuestions(null);
    setEditingQuestionIdx(null);

    try {
      const data = await generateQuestionsApi({
        topic: `${form.subject_name} - ${form.title}`,
        type: form.type,
        count: totalTierCount,
        optionCount: form.optionCount,
        difficultyBreakdown: difficultyConfig
      });

      if (!Array.isArray(data) || data.length === 0) {
        throw new Error('AI tidak mengembalikan butir soal yang valid.');
      }

      const expectedSlots: Array<'mudah' | 'sedang' | 'sukar'> = [
        ...Array(difficultyConfig.mudah.count).fill('mudah'),
        ...Array(difficultyConfig.sedang.count).fill('sedang'),
        ...Array(difficultyConfig.sukar.count).fill('sukar')
      ];

      // Normalise questions structure & enforce selected optionCount, difficulty, and points
      const formatted = data.map((q: any, idx: number) => {
        const qType = q.type || (form.type === 'essay' ? 'essay' : 'pg');
        const normalizedOpts =
          qType === 'pg'
            ? normalizeOptionsCount(q.options, form.optionCount)
            : [];
        const maxLetter = String.fromCharCode(65 + normalizedOpts.length - 1);
        const rawAns = String(q.answer || 'A').trim().toUpperCase().charAt(0);
        const safeAns = qType === 'pg' && rawAns >= 'A' && rawAns <= maxLetter ? rawAns : 'A';
        const diff = normalizeDifficultyValue(q.difficulty, expectedSlots[idx] || 'sedang');
        const rawPoints = Number(q.points);
        const pts = Number.isFinite(rawPoints) && rawPoints > 0 ? rawPoints : difficultyConfig[diff].points;

        return {
          type: qType,
          difficulty: diff,
          points: pts,
          question: q.question || 'Pertanyaan...',
          options: normalizedOpts,
          answer: qType === 'pg' ? safeAns : (q.answer || ''),
          answerKey: q.answerKey || q.answer || '',
          explanation: q.explanation || ''
        };
      });

      const nextMeta = {
        class_id: selectedClassIds.length === classes.length ? 'ALL_GRADE' : selectedClassIds[0],
        class_ids: [...selectedClassIds],
        subject_name: form.subject_name,
        title: form.title,
        type: form.type,
        kkm: form.kkm || 75,
        min_duration: Number(form.min_duration !== undefined ? form.min_duration : 15),
        max_duration: Number(form.max_duration || 60),
        weight_pg: Number(form.weight_pg ?? 70),
        weight_essay: Number(form.weight_essay ?? 30)
      };

      setGeneratedQuestions(formatted);
      setDraftMetadata(nextMeta);

      // If autoPublish is explicitly checked by user, publish directly
      if (autoPublish) {
        await publishQuestionsDirectly(formatted, nextMeta);
      }
    } catch (err: any) {
      alert(formatAiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  /**
   * Safely inserts task records into Supabase with automatic schema fallback.
   * If the Supabase Postgres schema cache does not have 'is_active' (or other optional column),
   * it gracefully retries without that column while keeping is_active intact inside the content JSON.
   */
  const insertTasksSafely = async (inserts: any[]): Promise<{ data: any; error: any }> => {
    if (!supabase) return { data: null, error: new Error('Supabase belum terkonfigurasi') };

    // 1. First attempt: normal insert with all columns
    const { data, error } = await supabase.from('tasks').insert(inserts);
    if (!error) return { data, error: null };

    const errStr = `${error.message || ''} ${error.details || ''}`.toLowerCase();
    const isColumnError = errStr.includes('column') || errStr.includes('schema cache') || error.code === 'PGRST204';

    // 2. Fallback if 'is_active' is missing from schema cache
    if (isColumnError && errStr.includes('is_active')) {
      console.warn('Kolom is_active belum ada di schema cache Supabase. Menggunakan fallback insert tanpa kolom is_active...');
      const fallbackInserts = inserts.map(item => {
        const { is_active, ...rest } = item;
        const safeContent = Array.isArray(rest.content)
          ? rest.content.map((q: any) => ({ ...q, is_active: is_active !== false }))
          : [{ is_active: is_active !== false }];
        return { ...rest, content: safeContent };
      });

      const retryResult = await supabase.from('tasks').insert(fallbackInserts);
      if (!retryResult.error) return retryResult;

      const retryErrStr = `${retryResult.error.message || ''} ${retryResult.error.details || ''}`.toLowerCase();
      // Additional fallback if other newly added columns are also missing in schema cache
      if (retryErrStr.includes('column') || retryErrStr.includes('schema cache') || retryResult.error.code === 'PGRST204') {
        const minimalInserts = fallbackInserts.map(item => {
          const { weight_pg, weight_essay, min_duration, max_duration, ...rest } = item;
          return {
            ...rest,
            duration: max_duration || item.duration || 60
          };
        });
        return await supabase.from('tasks').insert(minimalInserts);
      }
      return retryResult;
    }

    // 3. Fallback if other optional columns (weight_pg/weight_essay) are missing
    if (isColumnError && (errStr.includes('weight_pg') || errStr.includes('weight_essay') || errStr.includes('min_duration') || errStr.includes('max_duration'))) {
      const minimalInserts = inserts.map(item => {
        const { is_active, weight_pg, weight_essay, min_duration, max_duration, ...rest } = item;
        const safeContent = Array.isArray(rest.content)
          ? rest.content.map((q: any) => ({ ...q, is_active: is_active !== false }))
          : [{ is_active: is_active !== false }];
        return {
          ...rest,
          duration: max_duration || item.duration || 60,
          content: safeContent
        };
      });
      return await supabase.from('tasks').insert(minimalInserts);
    }

    return { data, error };
  };

  const publishQuestionsDirectly = async (
    questionsToPublish: any[],
    meta = draftMetadata
  ) => {
    if (!questionsToPublish || questionsToPublish.length === 0 || !user) {
      alert('Tidak ada butir soal untuk diterbitkan.');
      return;
    }

    const targetIds: string[] =
      Array.isArray(meta.class_ids) && meta.class_ids.length > 0
        ? meta.class_ids
        : meta.class_id === 'ALL_GRADE'
        ? classes.map(c => c.id)
        : meta.class_id
        ? [meta.class_id]
        : [];

    if (targetIds.length === 0 || !meta.subject_name || !meta.title) {
      alert('Mohon pilih minimal 1 Target Kelas, Mata Pelajaran, dan Judul Soal sebelum menerbitkan.');
      return;
    }

    const minDur = Number(meta.min_duration !== undefined ? meta.min_duration : (form.min_duration || 0));
    const maxDur = Number(meta.max_duration || form.max_duration || 60);
    if (minDur > maxDur) {
      alert(`Minimal durasi pengerjaan (${minDur} menit) tidak boleh melebihi durasi maksimal ujian (${maxDur} menit)! Silakan sesuaikan kembali.`);
      return;
    }

    setSaving(true);
    try {
      const effectivePublishTime = scheduleType === 'SCHEDULED' && scheduledAt
        ? new Date(scheduledAt).toISOString()
        : new Date().toISOString();

      const questionsWithSchedule = questionsToPublish.map(q => ({
        ...q,
        published_at: effectivePublishTime,
        is_active: true
      }));

      const finalWeightPg = Number(meta.weight_pg !== undefined ? meta.weight_pg : (form.weight_pg ?? 70));
      const finalWeightEssay = Number(meta.weight_essay !== undefined ? meta.weight_essay : (form.weight_essay ?? 30));

      const inserts = targetIds.map(cid => ({
        guru_id: user.id,
        class_id: cid,
        subject_name: meta.subject_name,
        title: meta.title,
        type: meta.type,
        kkm: Number(meta.kkm || form.kkm || 75),
        min_duration: minDur,
        max_duration: maxDur,
        duration: maxDur,
        weight_pg: finalWeightPg,
        weight_essay: finalWeightEssay,
        is_active: true,
        content: questionsWithSchedule
      }));

      const { error } = await insertTasksSafely(inserts);
      if (error) throw error;

      const targetNames = targetIds
        .map(id => classes.find(c => c.id === id)?.name)
        .filter(Boolean)
        .map(n => `Kelas ${n}`)
        .join(', ');

      const durInfo = `Durasi: Maksimal ${maxDur} menit${minDur > 0 ? `, Minimal ${minDur} menit` : ''}`;
      const isFuture = new Date(effectivePublishTime).getTime() > Date.now();
      const formattedTime = new Date(effectivePublishTime).toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'short' });
      if (isFuture) {
        alert(`✅ Sukses! Paket soal "${meta.title}" (${questionsToPublish.length} butir soal, ${durInfo}) telah dijadwalkan terbit ke ${inserts.length} kelas (${targetNames}) pada ${formattedTime} WIB.`);
      } else {
        alert(`✅ Sukses! Paket soal "${meta.title}" (${questionsToPublish.length} butir soal, ${durInfo}) berhasil diterbitkan ke ${inserts.length} kelas (${targetNames}).`);
      }

      // Clear draft after publish
      setGeneratedQuestions(null);
      setEditingQuestionIdx(null);
      setForm(prev => ({ ...prev, class_id: '', subject_name: teacherSubjects[0] || '', title: '', type: 'pg', count: 5 }));
      setSelectedClassIds([]);
      setCustomTopic(false);
      fetchTasks();
    } catch (err: any) {
      alert('Gagal menerbitkan soal: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handlePublishTask = async () => {
    if (!generatedQuestions) return;
    await publishQuestionsDirectly(generatedQuestions, draftMetadata);
  };

  const handleDeleteTask = async (id: string) => {
    if (!confirm('Apakah Anda yakin ingin menghapus paket soal/tugas ini? Data nilai siswa untuk tugas ini juga akan terhapus.')) return;
    const { error } = await supabase.from('tasks').delete().eq('id', id);
    if (!error) fetchTasks();
  };

  const removeQuestion = (idx: number) => {
    if (!generatedQuestions) return;
    if (generatedQuestions.length <= 1) {
      if (!confirm('Ini adalah butir soal terakhir. Yakin ingin menghapusnya?')) return;
    }
    const updated = generatedQuestions.filter((_, i) => i !== idx);
    setGeneratedQuestions(updated);
    if (editingQuestionIdx === idx) setEditingQuestionIdx(null);
  };

  const duplicateQuestion = (idx: number) => {
    if (!generatedQuestions) return;
    const target = generatedQuestions[idx];
    const clone = JSON.parse(JSON.stringify(target));
    clone.question = `${clone.question} (Salinan)`;
    const updated = [...generatedQuestions];
    updated.splice(idx + 1, 0, clone);
    setGeneratedQuestions(updated);
    setEditingQuestionIdx(idx + 1);
  };

  const moveQuestion = (idx: number, direction: 'up' | 'down') => {
    if (!generatedQuestions) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= generatedQuestions.length) return;
    
    const updated = [...generatedQuestions];
    const temp = updated[idx];
    updated[idx] = updated[targetIdx];
    updated[targetIdx] = temp;
    setGeneratedQuestions(updated);
    setEditingQuestionIdx(targetIdx);
  };

  const addManualQuestion = () => {
    const isEssayDefault = form.type === 'essay';
    const newQ = {
      type: isEssayDefault ? 'essay' : 'pg',
      difficulty: 'sedang' as const,
      points: difficultyConfig.sedang.points || 20,
      question: 'Tulis pertanyaan baru di sini...',
      options: isEssayDefault ? [] : buildDefaultOptions(form.optionCount),
      answer: isEssayDefault ? '' : 'A',
      answerKey: '',
      explanation: 'Penjelasan jawaban'
    };
    if (generatedQuestions) {
      setGeneratedQuestions([...generatedQuestions, newQ]);
      setEditingQuestionIdx(generatedQuestions.length);
    } else {
      const initialClassIds = selectedClassIds.length > 0
        ? [...selectedClassIds]
        : classes[0]?.id ? [classes[0].id] : [];
      if (selectedClassIds.length === 0 && initialClassIds.length > 0) {
        setSelectedClassIds(initialClassIds);
      }
      setGeneratedQuestions([newQ]);
      setDraftMetadata({
        class_id: initialClassIds[0] || '',
        class_ids: initialClassIds,
        subject_name: form.subject_name || (teacherSubjects[0] || 'Mata Pelajaran'),
        title: form.title || 'Paket Soal Manual Baru',
        type: form.type || 'pg',
        kkm: form.kkm || 75,
        min_duration: Number(form.min_duration || 0),
        max_duration: Number(form.max_duration || 60),
        weight_pg: form.weight_pg ?? 70,
        weight_essay: form.weight_essay ?? 30
      });
      setEditingQuestionIdx(0);
    }
  };

  const handleDownloadWordTemplate = async () => {
    try {
      await downloadWordQuestionTemplate(
        form.optionCount,
        form.subject_name || teacherSubjects[0] || 'Mata Pelajaran',
        form.title || 'Evaluasi Pembelajaran'
      );
    } catch (err: any) {
      alert('Gagal mengunduh template Word: ' + err.message);
    }
  };

  const handleWordFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportingFile(true);
    setImportFileName(file.name);
    try {
      const extracted = await extractWordFileWithImages(file);
      setImportRawText(extracted.text);
      setImportImageMap(extracted.images || {});
    } catch (err: any) {
      alert('Gagal membaca file Word: ' + (err.message || 'Format file tidak didukung'));
    } finally {
      setImportingFile(false);
      e.target.value = '';
    }
  };

  const handleImageUploadForQuestionList = async (
    file: File | undefined,
    onDone: (dataUrl: string) => void
  ) => {
    if (!file) return;
    try {
      const optimized = await optimizeImageFileToDataUrl(file);
      if (optimized) onDone(optimized);
    } catch (err: any) {
      alert('Gagal memproses gambar: ' + (err.message || 'File gambar tidak valid'));
    }
  };

  const handleProcessWordImport = () => {
    const parsedRaw = parseQuestionsFromText(importRawText, form.optionCount, importImageMap);
    if (parsedRaw.length === 0) {
      alert(
        'Tidak ditemukan butir soal yang terdeteksi.\n\nPastikan Anda menggunakan Template Tabel Word (1 tabel = 1 soal dengan baris TS, Kesukaran [Mudah/Sedang/Sukar], KJ, nomor soal, dan opsi A–E) atau format teks bernomor (1., A.–E., Kunci: A).'
      );
      return;
    }

    const parsed = parsedRaw.map(q => {
      const diff = normalizeDifficultyValue(q.difficulty, 'sedang');
      const pts = Number(q.points) > 0 ? Number(q.points) : difficultyConfig[diff].points;
      return { ...q, difficulty: diff, points: pts };
    });

    const initialClassIds = selectedClassIds.length > 0
      ? [...selectedClassIds]
      : classes[0]?.id ? [classes[0].id] : [];
    if (selectedClassIds.length === 0 && initialClassIds.length > 0) {
      setSelectedClassIds(initialClassIds);
    }

    const hasPg = parsed.some(q => q.type === 'pg');
    const hasEssay = parsed.some(q => q.type === 'essay');
    const detectedType = hasPg && hasEssay ? 'mixed' : hasEssay ? 'essay' : 'pg';

    if (generatedQuestions && importMode === 'append') {
      setGeneratedQuestions([...generatedQuestions, ...parsed]);
    } else {
      setGeneratedQuestions(parsed);
      setDraftMetadata({
        class_id: initialClassIds[0] || '',
        class_ids: initialClassIds,
        subject_name: form.subject_name || (teacherSubjects[0] || 'Mata Pelajaran'),
        title: form.title || (importFileName ? importFileName.replace(/\.[^.]+$/, '') : 'Paket Soal Import Word'),
        type: detectedType,
        kkm: form.kkm || 75,
        min_duration: Number(form.min_duration || 0),
        max_duration: Number(form.max_duration || 60),
        weight_pg: Number(form.weight_pg ?? 70),
        weight_essay: Number(form.weight_essay ?? 30)
      });
    }

    setShowImportModal(false);
    setImportRawText('');
    setImportImageMap({});
    setImportFileName('');
  };

  // Save changes to existing task
  const handleSaveEditedTask = async () => {
    if (!editingExistingTask) return;

    const editMinDur = Number(editingExistingTask.min_duration || 0);
    const editMaxDur = Number(editingExistingTask.max_duration || editingExistingTask.duration || 60);
    if (editMinDur > editMaxDur) {
      alert(`Minimal durasi pengerjaan (${editMinDur} menit) tidak boleh melebihi durasi maksimal ujian (${editMaxDur} menit)! Silakan sesuaikan kembali.`);
      return;
    }

    setSavingEditTask(true);

    try {
      const { error } = await supabase
        .from('tasks')
        .update({
          title: editingExistingTask.title,
          subject_name: editingExistingTask.subject_name,
          class_id: editingExistingTask.class_id,
          type: editingExistingTask.type,
          kkm: Number(editingExistingTask.kkm || 75),
          min_duration: editMinDur,
          max_duration: editMaxDur,
          duration: editMaxDur,
          weight_pg: Number(editingExistingTask.weight_pg ?? 70),
          weight_essay: Number(editingExistingTask.weight_essay ?? 30),
          content: editingExistingTask.content
        })
        .eq('id', editingExistingTask.id);

      if (error) throw error;

      alert('✅ Sukses! Perubahan paket soal berhasil disimpan.');
      setEditingExistingTask(null);
      fetchTasks();
    } catch (err: any) {
      alert('Gagal menyimpan perubahan: ' + err.message);
    } finally {
      setSavingEditTask(false);
    }
  };

  // Open modal to re-publish an existing task to other classes
  const openRepublishModal = (task: any) => {
    const clonedQuestions = JSON.parse(JSON.stringify(task.content || []));
    setRepublishTask(task);
    setRepublishClassIds([]);
    setRepublishTitle(task.title || '');
    setRepublishKkm(task.kkm !== undefined && task.kkm !== null ? task.kkm : 75);
    setRepublishMinDuration(task.min_duration !== undefined && task.min_duration !== null ? task.min_duration : 15);
    setRepublishMaxDuration(task.max_duration || task.duration || 60);
    setRepublishWeightPg(task.weight_pg !== undefined && task.weight_pg !== null ? Number(task.weight_pg) : 70);
    setRepublishWeightEssay(task.weight_essay !== undefined && task.weight_essay !== null ? Number(task.weight_essay) : 30);
    setRepublishScheduleType('NOW');
    setRepublishQuestions(clonedQuestions);
    setShowRepublishQuestionEditor(false);
  };

  const toggleRepublishClass = (classId: string) => {
    setRepublishClassIds(prev => 
      prev.includes(classId) ? prev.filter(id => id !== classId) : [...prev, classId]
    );
  };

  const handleSelectAllOtherClasses = () => {
    if (!republishTask) return;
    const otherClassIds = classes.filter(c => c.id !== republishTask.class_id).map(c => c.id);
    if (republishClassIds.length === otherClassIds.length) {
      setRepublishClassIds([]);
    } else {
      setRepublishClassIds(otherClassIds);
    }
  };

  // Execute re-publishing to selected classes
  const handleExecuteRepublish = async () => {
    if (!republishTask || !user) return;
    if (republishClassIds.length === 0) {
      alert('Mohon pilih minimal 1 Target Kelas untuk menerbitkan paket soal ini!');
      return;
    }
    if (!republishTitle.trim()) {
      alert('Judul paket soal tidak boleh kosong!');
      return;
    }
    if (!Array.isArray(republishQuestions) || republishQuestions.length === 0) {
      alert('Paket soal harus memiliki minimal 1 butir pertanyaan!');
      return;
    }

    const minDur = Number(republishMinDuration || 0);
    const maxDur = Number(republishMaxDuration || 60);
    if (minDur > maxDur) {
      alert(`Minimal durasi pengerjaan (${minDur} menit) tidak boleh melebihi durasi maksimal ujian (${maxDur} menit)! Silakan sesuaikan kembali.`);
      return;
    }

    setSavingRepublish(true);
    try {
      const effectivePublishTime = republishScheduleType === 'SCHEDULED' && republishScheduledAt
        ? new Date(republishScheduledAt).toISOString()
        : new Date().toISOString();

      const questionsWithSchedule = republishQuestions.map(q => ({
        ...q,
        published_at: effectivePublishTime,
        is_active: true
      }));

      const inserts = republishClassIds.map(cid => ({
        guru_id: user.id,
        class_id: cid,
        subject_name: republishTask.subject_name || form.subject_name || 'Mata Pelajaran',
        title: republishTitle.trim(),
        type: republishTask.type || 'pg',
        kkm: Number(republishKkm || 75),
        min_duration: minDur,
        max_duration: maxDur,
        duration: maxDur,
        weight_pg: Number(republishWeightPg || 70),
        weight_essay: Number(republishWeightEssay || 30),
        is_active: true,
        content: questionsWithSchedule
      }));

      const { error } = await insertTasksSafely(inserts);
      if (error) throw error;

      const targetNames = republishClassIds
        .map(id => classes.find(c => c.id === id)?.name)
        .filter(Boolean)
        .map(n => `Kelas ${n}`)
        .join(', ');

      const isFuture = new Date(effectivePublishTime).getTime() > Date.now();
      const formattedTime = new Date(effectivePublishTime).toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'short' });

      if (isFuture) {
        alert(`✅ Sukses! Paket soal "${republishTitle}" (${republishQuestions.length} butir) telah dijadwalkan terbit ke ${inserts.length} kelas (${targetNames}) pada ${formattedTime} WIB.`);
      } else {
        alert(`✅ Sukses! Paket soal "${republishTitle}" (${republishQuestions.length} butir) berhasil diterbitkan ke ${inserts.length} kelas (${targetNames}).`);
      }

      setRepublishTask(null);
      fetchTasks();
    } catch (err: any) {
      alert('Gagal menerbitkan paket soal ke kelas lain: ' + (err?.message || String(err)));
    } finally {
      setSavingRepublish(false);
    }
  };

  // Load published task into Draft Editor for comprehensive editing and multi-class publishing
  const handleLoadTaskToDraft = (task: any) => {
    const content = JSON.parse(JSON.stringify(task.content || []));
    if (!Array.isArray(content) || content.length === 0) {
      alert('Paket soal tidak memiliki butir pertanyaan.');
      return;
    }

    if (generatedQuestions && generatedQuestions.length > 0) {
      const confirmReplace = confirm(
        'Saat ini terdapat draf soal yang sedang dibuka di editor. Apakah Anda ingin memuat paket soal ini ke dalam draf editor?'
      );
      if (!confirmReplace) return;
    }

    setGeneratedQuestions(content);
    setDraftMetadata({
      class_id: '',
      class_ids: [],
      subject_name: task.subject_name || '',
      title: task.title || '',
      type: task.type || 'pg',
      kkm: task.kkm !== undefined && task.kkm !== null ? task.kkm : 75,
      min_duration: task.min_duration !== undefined && task.min_duration !== null ? task.min_duration : 15,
      max_duration: task.max_duration || task.duration || 60,
      weight_pg: task.weight_pg ?? 70,
      weight_essay: task.weight_essay ?? 30
    });
    setForm(prev => ({
      ...prev,
      subject_name: task.subject_name || prev.subject_name,
      title: task.title || prev.title,
      type: task.type || 'pg',
      kkm: task.kkm !== undefined && task.kkm !== null ? task.kkm : 75,
      min_duration: task.min_duration !== undefined && task.min_duration !== null ? task.min_duration : 15,
      max_duration: task.max_duration || task.duration || 60
    }));
    setSelectedClassIds([]);
    setEditingQuestionIdx(null);

    // Close any open modals
    setSelectedTask(null);
    setEditingExistingTask(null);
    setRepublishTask(null);

    // Smooth scroll to top draft editor section
    setTimeout(() => {
      window.scrollTo({ top: 400, behavior: 'smooth' });
    }, 150);

    alert(`✅ Paket soal "${task.title}" (${content.length} butir) berhasil dimuat ke Editor Draf!\n\nAnda dapat mengedit soal, kunci jawaban, dan memilih kelas target lainnya di bagian draf untuk diterbitkan.`);
  };

  const handleDownloadTaskWord = async (task: any) => {
    try {
      const clsName = task.className || getClassName(task.class_id);
      await downloadPublishedTaskAsWord(task, clsName, task.kkm, user?.name);
    } catch (err: any) {
      alert('Gagal mengunduh soal Word: ' + (err?.message || String(err)));
    }
  };

  // Filter and deduplicate topics for the selected subject
  const uniqueMaterialTopics: string[] = Array.from(
    new Set(
      materialTopics
        .filter(m => {
          if (!form.subject_name) return true;
          return !m.subject_name || 
            m.subject_name.toLowerCase().includes(form.subject_name.toLowerCase()) || 
            form.subject_name.toLowerCase().includes(m.subject_name.toLowerCase());
        })
        .map(m => String(m.topic || m.title || ''))
        .filter(Boolean)
    )
  );

  const toggleTopic = (topicName: string) => {
    let updated: string[];
    if (selectedTopics.includes(topicName)) {
      updated = selectedTopics.filter(t => t !== topicName);
    } else {
      updated = [...selectedTopics, topicName];
    }
    setSelectedTopics(updated);
    setForm(prev => ({ ...prev, title: updated.join(', ') }));
  };

  const getClassName = (classId: string) => {
    const c = classes.find(item => item.id === classId);
    return c ? c.name : '-';
  };

  return (
    <div className="space-y-8 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Buat Soal & Ujian (AI)</h1>
        <p className="text-gray-500">
          Buat soal Pilihan Ganda, Esai, atau Campuran secara otomatis dengan AI, edit butir soal sebelum terbit, lalu bagikan ke siswa.
        </p>
      </div>

      {/* Generator Form */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
        <div className="flex items-center justify-between mb-4 border-b border-gray-100 pb-3">
          <h2 className="font-bold text-gray-900 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-blue-600" /> Form Racik Soal AI
          </h2>
          <span className="text-xs px-2.5 py-1 bg-blue-50 text-blue-700 font-semibold rounded-full border border-blue-100">
            Draf & Review Mode
          </span>
        </div>

        <form onSubmit={handleGenerateQuestions} className="space-y-6">
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Multi-Select Target Kelas */}
            <div className="md:col-span-2 lg:col-span-1">
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-medium text-gray-700 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-blue-600" />
                  <span>Pilih Target Kelas ({selectedClassIds.length} Dipilih)</span>
                </label>
                <button
                  type="button"
                  onClick={handleSelectAllClasses}
                  className="text-xs font-bold text-blue-600 hover:text-blue-800"
                >
                  {selectedClassIds.length === classes.length && classes.length > 0
                    ? 'Reset Pilihan'
                    : '✓ Pilih Semua Kelas'}
                </button>
              </div>
              <div className="p-3 bg-gray-50 border border-gray-300 rounded-xl max-h-40 overflow-y-auto space-y-1.5">
                {classes.length === 0 ? (
                  <p className="text-xs text-gray-400 py-2 text-center">Belum ada daftar kelas.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-1.5">
                    {classes.map(c => {
                      const isChecked = selectedClassIds.includes(c.id);
                      return (
                        <label
                          key={c.id}
                          className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs cursor-pointer transition ${
                            isChecked
                              ? 'bg-blue-600 text-white font-bold border-blue-600 shadow-2xs'
                              : 'bg-white hover:bg-blue-50/60 text-gray-700 border-gray-200 font-medium'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectClass(c.id)}
                            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 w-3.5 h-3.5"
                          />
                          <span className="truncate">Kelas {c.name}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
              <p className="text-[11px] text-gray-500 mt-1">
                Centang satu atau beberapa kelas sekaligus untuk membagikan paket soal ini.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Mata Pelajaran</label>
              {teacherSubjects.length > 0 ? (
                <select
                  required
                  value={form.subject_name}
                  onChange={e => {
                    const newSub = e.target.value;
                    setForm({ ...form, subject_name: newSub, title: '' });
                  }}
                  className="w-full p-3 bg-gray-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 font-bold"
                >
                  <option value="">-- Pilih Mata Pelajaran --</option>
                  {teacherSubjects.map((sub, idx) => (
                    <option key={idx} value={sub}>{sub}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  required
                  value={form.subject_name}
                  onChange={e => setForm({ ...form, subject_name: e.target.value })}
                  placeholder="Contoh: Matematika"
                  className="w-full p-3 bg-gray-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500"
                />
              )}
            </div>

            <div className="md:col-span-2 lg:col-span-1">
              <div className="flex items-center justify-between mb-2">
                <label className="block text-sm font-medium text-gray-700">
                  Judul / Topik Soal
                </label>
                {uniqueMaterialTopics.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomTopic(!customTopic);
                      if (!customTopic) setSelectedTopics([]);
                    }}
                    className="text-xs font-bold text-blue-600 hover:text-blue-800"
                  >
                    {customTopic ? '← Pilih dari Bahan Ajar' : '+ Ketik Manual'}
                  </button>
                )}
              </div>

              {!customTopic && uniqueMaterialTopics.length > 0 ? (
                <div className="space-y-2">
                  <div className="p-3 bg-gray-50 border border-gray-300 rounded-xl max-h-40 overflow-y-auto space-y-2">
                    <div className="text-xs text-gray-500 font-medium border-b border-gray-200 pb-1 mb-1 flex justify-between">
                      <span>Centang Topik:</span>
                      <span className="font-bold text-blue-600">{selectedTopics.length} Terpilih</span>
                    </div>
                    {uniqueMaterialTopics.map((topName, idx) => {
                      const isChecked = selectedTopics.includes(topName);
                      return (
                        <label 
                          key={idx} 
                          className={`flex items-center gap-2 text-xs p-2 rounded-lg cursor-pointer transition font-medium ${
                            isChecked ? 'bg-blue-100 text-blue-900 font-bold border border-blue-300' : 'bg-white hover:bg-gray-100 border border-gray-200 text-gray-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleTopic(topName)}
                            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 w-4 h-4"
                          />
                          <span className="flex-1 truncate">{topName}</span>
                        </label>
                      );
                    })}
                  </div>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={e => setForm({ ...form, title: e.target.value })}
                    placeholder="Judul Soal Tergabung"
                    className="w-full p-2 text-xs font-semibold bg-white border border-gray-200 rounded-lg text-gray-700"
                  />
                </div>
              ) : (
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={e => setForm({ ...form, title: e.target.value })}
                    placeholder="Contoh: Ulangan Harian Bab 1"
                    className="w-full p-3 bg-gray-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Jenis Soal</label>
              <select
                value={form.type}
                onChange={e => setForm({ ...form, type: e.target.value })}
                className="w-full p-3 bg-gray-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 font-medium"
              >
                <option value="pg">Pilihan Ganda (PG)</option>
                <option value="essay">Esai</option>
                <option value="mixed">Campuran (PG & Esai)</option>
              </select>
            </div>

            {/* Opsi Bobot Soal untuk Pilihan Campuran PG & Esai */}
            {form.type === 'mixed' && (
              <div className="md:col-span-2 lg:col-span-3 p-4 bg-gradient-to-r from-blue-50 via-indigo-50/70 to-blue-50 rounded-2xl border border-blue-200/90 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Percent className="w-4 h-4 text-blue-600" />
                    <span className="text-sm font-bold text-gray-900">
                      Pengaturan Bobot Soal (PG & Esai)
                    </span>
                  </div>
                  <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                    (Number(form.weight_pg || 0) + Number(form.weight_essay || 0)) === 100
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : 'bg-red-100 text-red-800 border-red-300'
                  }`}>
                    Total: {Number(form.weight_pg || 0) + Number(form.weight_essay || 0)}% (Wajib 100%)
                  </span>
                </div>
                <p className="text-xs text-gray-600">
                  Tentukan persentase bobot penilaian soal PG dan Esai untuk menentukan nilai akhir siswa secara otomatis dan terbobot.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div className="p-3 bg-white rounded-xl border border-blue-200 space-y-1.5 shadow-2xs">
                    <label className="block text-xs font-bold text-blue-900 flex items-center justify-between">
                      <span>Bobot Nilai PG (%)</span>
                      <span className="font-extrabold text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                        {form.weight_pg}%
                      </span>
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={form.weight_pg}
                        onChange={e => {
                          const val = Number(e.target.value);
                          setForm({ ...form, weight_pg: val, weight_essay: 100 - val });
                        }}
                        className="flex-1 accent-blue-600 cursor-pointer"
                      />
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={form.weight_pg}
                        onChange={e => {
                          const val = Math.min(100, Math.max(0, Number(e.target.value)));
                          setForm({ ...form, weight_pg: val, weight_essay: 100 - val });
                        }}
                        className="w-16 p-1.5 bg-gray-50 border border-blue-300 rounded-lg text-center font-bold text-blue-950 text-xs"
                      />
                      <span className="text-xs font-bold text-gray-500">%</span>
                    </div>
                  </div>

                  <div className="p-3 bg-white rounded-xl border border-indigo-200 space-y-1.5 shadow-2xs">
                    <label className="block text-xs font-bold text-indigo-900 flex items-center justify-between">
                      <span>Bobot Nilai Esai (%)</span>
                      <span className="font-extrabold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                        {form.weight_essay}%
                      </span>
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={form.weight_essay}
                        onChange={e => {
                          const val = Number(e.target.value);
                          setForm({ ...form, weight_essay: val, weight_pg: 100 - val });
                        }}
                        className="flex-1 accent-indigo-600 cursor-pointer"
                      />
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={form.weight_essay}
                        onChange={e => {
                          const val = Math.min(100, Math.max(0, Number(e.target.value)));
                          setForm({ ...form, weight_essay: val, weight_pg: 100 - val });
                        }}
                        className="w-16 p-1.5 bg-gray-50 border border-indigo-300 rounded-lg text-center font-bold text-indigo-950 text-xs"
                      />
                      <span className="text-xs font-bold text-gray-500">%</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Jumlah Pilihan Jawaban untuk Soal PG */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center gap-1.5">
                <ListOrdered className="w-4 h-4 text-blue-600" />
                <span>Jumlah Pilihan Jawaban (PG)</span>
              </label>
              <select
                value={form.optionCount}
                disabled={form.type === 'essay'}
                onChange={e => setForm({ ...form, optionCount: Number(e.target.value) })}
                className="w-full p-3 bg-gray-50 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 font-bold text-gray-900 disabled:opacity-50"
              >
                <option value={3}>3 Pilihan Jawaban (A, B, C)</option>
                <option value={4}>4 Pilihan Jawaban (A, B, C, D)</option>
                <option value={5}>5 Pilihan Jawaban (A, B, C, D, E)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Jumlah Total Butir Soal (AI)</label>
              <input
                type="number"
                min={1}
                max={50}
                required
                value={form.count}
                onChange={e => {
                  const nextTotal = Math.max(1, Math.min(50, Number(e.target.value) || 1));
                  setForm({ ...form, count: nextTotal });
                  setDifficultyConfig(prev => distributeCountToBreakdown(nextTotal, prev));
                }}
                placeholder="Jumlah soal, contoh: 10"
                className="w-full p-3 bg-gray-50 border border-gray-300 rounded-xl font-bold text-gray-900 focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-[11px] text-gray-500 mt-1">
                Otomatis sinkron dengan rincian jumlah Mudah, Sedang, dan Sukar di bawah.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center justify-between">
                <span>KKM (Kriteria Ketuntasan Minimal)</span>
                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  Acuan Kelulusan
                </span>
              </label>
              <input
                type="number"
                min={0}
                max={100}
                required
                value={form.kkm}
                onChange={e => setForm({ ...form, kkm: Math.min(100, Math.max(0, Number(e.target.value))) })}
                placeholder="Standar KKM, contoh: 75"
                className="w-full p-3 bg-gray-50 border border-gray-300 rounded-xl font-bold text-emerald-800 focus:ring-2 focus:ring-emerald-500"
              />
              <p className="text-[11px] text-gray-500 mt-1">
                Batas nilai minimal untuk menentukan status kelulusan siswa (Tuntas / Remedial).
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-blue-600" />
                  Durasi Maksimal (Waktu Ujian)
                </span>
                <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                  Hitung Mundur
                </span>
              </label>
              <div className="relative">
                <input
                  type="number"
                  min={1}
                  max={360}
                  required
                  value={form.max_duration}
                  onChange={e => setForm({ ...form, max_duration: Math.max(1, Number(e.target.value)) })}
                  placeholder="Contoh: 60"
                  className="w-full p-3 bg-gray-50 border border-gray-300 rounded-xl font-bold text-blue-900 focus:ring-2 focus:ring-blue-500 pr-16"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-500">
                  Menit
                </span>
              </div>
              <p className="text-[11px] text-gray-500 mt-1">
                Waktu maksimal pengerjaan soal. Durasi mundur akan tampil otomatis di layar siswa.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-amber-600" />
                  Minimal Durasi Pengerjaan
                </span>
                <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                  Kunci Kumpul
                </span>
              </label>
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  max={form.max_duration || 360}
                  required
                  value={form.min_duration}
                  onChange={e => setForm({ ...form, min_duration: Math.max(0, Number(e.target.value)) })}
                  placeholder="Contoh: 15"
                  className="w-full p-3 bg-gray-50 border border-gray-300 rounded-xl font-bold text-amber-900 focus:ring-2 focus:ring-amber-500 pr-16"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-500">
                  Menit
                </span>
              </div>
              <p className="text-[11px] text-gray-500 mt-1">
                Siswa tidak dapat mengumpulkan ujian sebelum minimal durasi ini tercapai.
              </p>
            </div>

            {/* Komposisi Tingkat Kesukaran & Poin per Soal */}
            <div className="md:col-span-2 lg:col-span-3 p-4 bg-slate-50/90 rounded-2xl border border-slate-200 space-y-3">
              {(() => {
                const totalTierCount =
                  difficultyConfig.mudah.count +
                  difficultyConfig.sedang.count +
                  difficultyConfig.sukar.count;
                const totalMaxPoints =
                  difficultyConfig.mudah.count * difficultyConfig.mudah.points +
                  difficultyConfig.sedang.count * difficultyConfig.sedang.points +
                  difficultyConfig.sukar.count * difficultyConfig.sukar.points;
                return (
                  <>
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <span className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                          <Layers className="w-4 h-4 text-blue-600" />
                          Komposisi Tingkat Kesukaran &amp; Poin Soal
                        </span>
                        <p className="text-xs text-gray-600 mt-0.5">
                          Atur jumlah butir soal dan poin masing-masing untuk kategori Mudah, Sedang, dan Sukar.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-xs font-bold px-2.5 py-1 rounded-lg border tabular-nums ${
                          totalTierCount > 0
                            ? 'bg-blue-50 text-blue-800 border-blue-200'
                            : 'bg-red-50 text-red-700 border-red-200'
                        }`}>
                          Total: {totalTierCount} Soal
                        </span>
                        <span className="text-xs font-bold px-2.5 py-1 rounded-lg border bg-emerald-50 text-emerald-800 border-emerald-200 tabular-nums">
                          Total Poin Maksimal: {totalMaxPoints} Poin
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {(
                        [
                          {
                            key: 'mudah',
                            title: 'Mudah (C1–C2)',
                            subtitle: 'Pemahaman dasar',
                            boxClass: 'bg-emerald-50/70 border-emerald-200',
                            titleClass: 'text-emerald-900',
                            badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          },
                          {
                            key: 'sedang',
                            title: 'Sedang (C3–C4)',
                            subtitle: 'Aplikasi & analisis',
                            boxClass: 'bg-amber-50/70 border-amber-200',
                            titleClass: 'text-amber-900',
                            badgeClass: 'bg-amber-100 text-amber-800 border-amber-300'
                          },
                          {
                            key: 'sukar',
                            title: 'Sukar (C5–C6 HOTS)',
                            subtitle: 'Evaluasi & kreasi',
                            boxClass: 'bg-rose-50/70 border-rose-200',
                            titleClass: 'text-rose-900',
                            badgeClass: 'bg-rose-100 text-rose-800 border-rose-300'
                          }
                        ] as const
                      ).map(tier => {
                        const cfg = difficultyConfig[tier.key];
                        return (
                          <div key={tier.key} className={`p-3.5 rounded-xl border space-y-2.5 ${tier.boxClass}`}>
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <p className={`text-xs font-bold ${tier.titleClass}`}>{tier.title}</p>
                                <p className="text-[11px] text-gray-600">{tier.subtitle}</p>
                              </div>
                              <span className={`text-[11px] font-bold px-2 py-0.5 rounded border tabular-nums ${tier.badgeClass}`}>
                                {cfg.count * cfg.points} Poin
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                                  Jumlah Soal
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={50}
                                  value={cfg.count}
                                  onChange={e => updateDifficultyTier(tier.key, 'count', Number(e.target.value))}
                                  className="w-full p-2 bg-white border border-gray-300 rounded-lg text-xs font-bold text-gray-900 text-center tabular-nums focus:ring-2 focus:ring-blue-500"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                                  Poin / Soal
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  max={1000}
                                  value={cfg.points}
                                  onChange={e => updateDifficultyTier(tier.key, 'points', Number(e.target.value))}
                                  className="w-full p-2 bg-white border border-gray-300 rounded-lg text-xs font-bold text-gray-900 text-center tabular-nums focus:ring-2 focus:ring-blue-500"
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                );
              })()}
            </div>

            <div className="md:col-span-2 lg:col-span-3">
              <label className="flex items-center gap-2 p-3 bg-blue-50/70 border border-blue-200 rounded-xl cursor-pointer w-full text-xs font-semibold text-blue-900 hover:bg-blue-100 transition">
                <input 
                  type="checkbox"
                  checked={autoPublish}
                  onChange={e => setAutoPublish(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4"
                />
                <span>⚡ Langsung terbitkan ke seluruh kelas terpilih setelah AI selesai meracik (tanpa review draf)</span>
              </label>
            </div>
          </div>

          {/* Pilihan Waktu Diterbitkan ke Siswa */}
          <div className="p-4 bg-gradient-to-r from-blue-50/80 via-indigo-50/50 to-slate-50 rounded-2xl border border-blue-200/80 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <label className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-blue-600" />
                Pilihan Waktu Diterbitkan ke Siswa
              </label>
              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                scheduleType === 'NOW'
                  ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                  : 'bg-amber-100 text-amber-900 border-amber-300'
              }`}>
                {scheduleType === 'NOW' ? '⚡ Langsung Terbit (Seketika)' : '🕒 Terjadwal Otomatis'}
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <label className={`p-3 rounded-xl border-2 cursor-pointer transition flex items-center gap-3 ${
                scheduleType === 'NOW' ? 'bg-white border-blue-600 shadow-sm ring-1 ring-blue-300' : 'bg-white/70 border-gray-200 hover:bg-white'
              }`}>
                <input
                  type="radio"
                  name="scheduleType"
                  checked={scheduleType === 'NOW'}
                  onChange={() => setScheduleType('NOW')}
                  className="text-blue-600 focus:ring-blue-500 w-4 h-4"
                />
                <div>
                  <p className="text-xs font-bold text-gray-900 flex items-center gap-1">
                    <span>🚀 Terbitkan Sekarang</span>
                  </p>
                  <p className="text-[11px] text-gray-500">Soal langsung tampil dan dapat dikerjakan siswa kelas target</p>
                </div>
              </label>

              <label className={`p-3 rounded-xl border-2 cursor-pointer transition flex items-center gap-3 ${
                scheduleType === 'SCHEDULED' ? 'bg-white border-blue-600 shadow-sm ring-1 ring-blue-300' : 'bg-white/70 border-gray-200 hover:bg-white'
              }`}>
                <input
                  type="radio"
                  name="scheduleType"
                  checked={scheduleType === 'SCHEDULED'}
                  onChange={() => setScheduleType('SCHEDULED')}
                  className="text-blue-600 focus:ring-blue-500 w-4 h-4"
                />
                <div>
                  <p className="text-xs font-bold text-gray-900 flex items-center gap-1">
                    <span>📅 Jadwalkan Waktu Tertentu</span>
                  </p>
                  <p className="text-[11px] text-gray-500">Soal terkunci dan otomatis dibuka saat tanggal/jam tiba</p>
                </div>
              </label>
            </div>

            {scheduleType === 'SCHEDULED' && (
              <div className="pt-2 p-3 bg-white rounded-xl border border-blue-200 flex flex-col sm:flex-row items-start sm:items-center gap-3 animate-fadeIn">
                <label className="text-xs font-bold text-gray-800 flex items-center gap-1 shrink-0">
                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
                  Pilih Tanggal & Waktu Rilis:
                </label>
                <input
                  type="datetime-local"
                  required={scheduleType === 'SCHEDULED'}
                  value={scheduledAt}
                  onChange={e => setScheduledAt(e.target.value)}
                  className="p-2 border border-gray-300 rounded-lg text-xs font-bold text-gray-900 focus:ring-2 focus:ring-blue-500 bg-gray-50"
                />
                <span className="text-[11px] text-blue-700 font-medium">
                  🕒 Siswa baru dapat membuka soal mulai waktu yang ditentukan (WIB).
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 transition flex items-center justify-center disabled:opacity-70 shadow-sm text-sm"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : <Sparkles className="w-5 h-5 mr-2" />}
              {loading ? 'AI Sedang Meracik Soal...' : 'Buatkan Soal dengan AI'}
            </button>

            <button
              type="button"
              onClick={addManualQuestion}
              className="px-4 py-3 bg-gray-100 text-gray-700 font-bold rounded-xl hover:bg-gray-200 transition flex items-center text-sm"
            >
              <PlusCircle className="w-4 h-4 mr-2 text-gray-600" /> + Tambah Soal Manual
            </button>

            <button
              type="button"
              onClick={() => {
                setImportMode(generatedQuestions ? 'append' : 'replace');
                setShowImportModal(true);
              }}
              className="px-4 py-3 bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold rounded-xl hover:bg-indigo-100 transition flex items-center text-sm gap-2"
            >
              <Upload className="w-4 h-4 text-indigo-600" /> Import Soal dari Word
            </button>

            <button
              type="button"
              onClick={handleDownloadWordTemplate}
              className="px-4 py-3 bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold rounded-xl hover:bg-emerald-100 transition flex items-center text-sm gap-2"
              title="Download Template Format Microsoft Word (.docx) untuk Soal Manual"
            >
              <Download className="w-4 h-4 text-emerald-600" /> Template Format Word (.docx)
            </button>
          </div>
        </form>
      </div>

      {/* Generated Preview & Interactive Question Editor */}
      {generatedQuestions && (
        <div className="bg-white rounded-2xl shadow-lg border-2 border-blue-300 overflow-hidden animate-fadeIn">
          {/* Action Header Banner */}
          <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 p-5 text-white flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 bg-amber-400 text-amber-950 text-xs font-extrabold rounded-full uppercase tracking-wider">
                  Draf Belum Terbit
                </span>
                <h2 className="text-xl font-bold">Hasil Soal ({generatedQuestions.length} Butir Soal)</h2>
              </div>
              <p className="text-xs text-blue-100 mt-1">
                ℹ️ Mudah: {generatedQuestions.filter(q => normalizeDifficultyValue(q.difficulty) === 'mudah').length} · Sedang: {generatedQuestions.filter(q => normalizeDifficultyValue(q.difficulty) === 'sedang').length} · Sukar: {generatedQuestions.filter(q => normalizeDifficultyValue(q.difficulty) === 'sukar').length} · Total Poin Maksimal: <strong>{generatedQuestions.reduce((acc, q) => acc + (Number(q.points) > 0 ? Number(q.points) : 10), 0)} Poin</strong>. Review draf di bawah lalu klik <strong>"Terbitkan ke Siswa Sekarang"</strong>.
              </p>
            </div>

            <div className="flex items-center gap-2.5 w-full md:w-auto flex-wrap">
              <button
                type="button"
                onClick={addManualQuestion}
                className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold backdrop-blur-sm transition flex items-center"
              >
                <PlusCircle className="w-4 h-4 mr-1" /> + Tambah Butir
              </button>

              <button
                type="button"
                onClick={() => {
                  setImportMode('append');
                  setShowImportModal(true);
                }}
                className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold backdrop-blur-sm transition flex items-center"
              >
                <Upload className="w-4 h-4 mr-1" /> + Import Word
              </button>

              <button
                type="button"
                onClick={() => {
                  if (confirm('Yakin ingin membuang draf soal ini?')) {
                    setGeneratedQuestions(null);
                    setEditingQuestionIdx(null);
                  }
                }}
                className="px-3 py-2 bg-red-500/20 hover:bg-red-500/30 text-red-200 border border-red-400/30 rounded-xl text-xs font-bold transition flex items-center"
              >
                <Trash2 className="w-4 h-4 mr-1" /> Buang Draf
              </button>

              <button
                onClick={handlePublishTask}
                disabled={saving}
                className="flex-1 md:flex-none px-6 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold rounded-xl shadow-md transition flex items-center justify-center disabled:opacity-50 text-sm"
              >
                {saving ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : <Send className="w-5 h-5 mr-2" />}
                {saving ? 'Menerbitkan...' : '🚀 Terbitkan ke Siswa Sekarang'}
              </button>
            </div>
          </div>

          {/* Draft Metadata Customizer (Supports Multiple Classes) */}
          <div className="p-4 bg-blue-50/60 border-b border-blue-200 space-y-3 text-xs">
            <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-3">
              <div className="sm:col-span-2 md:col-span-2">
                <label className="block font-bold text-gray-700 mb-1">Judul Paket Soal</label>
                <input
                  type="text"
                  value={draftMetadata.title}
                  onChange={e => setDraftMetadata({ ...draftMetadata, title: e.target.value })}
                  className="w-full p-2 bg-white border border-gray-300 rounded-lg font-bold text-gray-900"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1">Mata Pelajaran</label>
                <input
                  type="text"
                  value={draftMetadata.subject_name}
                  onChange={e => setDraftMetadata({ ...draftMetadata, subject_name: e.target.value })}
                  className="w-full p-2 bg-white border border-gray-300 rounded-lg font-semibold text-gray-900"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1">KKM (Nilai Kelulusan)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={draftMetadata.kkm || 75}
                  onChange={e => setDraftMetadata({ ...draftMetadata, kkm: Number(e.target.value) })}
                  className="w-full p-2 bg-white border border-gray-300 rounded-lg font-bold text-emerald-800"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 pt-1 border-t border-blue-200/60">
              <div>
                <label className="block font-bold text-gray-700 mb-1 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-blue-600" /> Durasi Maksimal Ujian (Menit)
                </label>
                <input
                  type="number"
                  min={1}
                  max={360}
                  value={draftMetadata.max_duration || 60}
                  onChange={e => setDraftMetadata({ ...draftMetadata, max_duration: Math.max(1, Number(e.target.value)) })}
                  className="w-full p-2 bg-white border border-gray-300 rounded-lg font-bold text-blue-900"
                />
                <p className="text-[10px] text-gray-500 mt-0.5">Waktu hitung mundur ujian siswa.</p>
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1 flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 text-amber-600" /> Minimal Durasi Pengerjaan (Menit)
                </label>
                <input
                  type="number"
                  min={0}
                  max={draftMetadata.max_duration || 360}
                  value={draftMetadata.min_duration ?? 15}
                  onChange={e => setDraftMetadata({ ...draftMetadata, min_duration: Math.max(0, Number(e.target.value)) })}
                  className="w-full p-2 bg-white border border-gray-300 rounded-lg font-bold text-amber-900"
                />
                <p className="text-[10px] text-gray-500 mt-0.5">Siswa tidak boleh mengumpulkan sebelum menit ini.</p>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block font-bold text-gray-700">
                  Target Kelas Penerima Soal ({draftMetadata.class_ids?.length || 0} Kelas Dipilih)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const allSelected = (draftMetadata.class_ids?.length || 0) === classes.length;
                    const nextIds = allSelected ? [] : classes.map(c => c.id);
                    setDraftMetadata({
                      ...draftMetadata,
                      class_ids: nextIds,
                      class_id: allSelected ? '' : 'ALL_GRADE'
                    });
                  }}
                  className="text-xs font-bold text-blue-700 hover:underline"
                >
                  {(draftMetadata.class_ids?.length || 0) === classes.length ? 'Reset Pilihan Kelas' : '✓ Pilih Semua Kelas'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {classes.map(c => {
                  const isChecked = (draftMetadata.class_ids || []).includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleDraftClass(c.id)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition flex items-center gap-1.5 ${
                        isChecked
                          ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                          : 'bg-white text-gray-700 border-gray-300 hover:bg-blue-50'
                      }`}
                    >
                      {isChecked && <Check className="w-3.5 h-3.5" />}
                      <span>Kelas {c.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bobot PG & Esai pada Draf Soal jika Campuran / memiliki kedua jenis soal */}
            {generatedQuestions && (generatedQuestions.some(q => q.type === 'pg') && generatedQuestions.some(q => q.type === 'essay') || draftMetadata.type === 'mixed') && (
              <div className="pt-2 border-t border-blue-200/80 p-3 bg-white rounded-xl border border-blue-200 space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-1">
                  <span className="font-bold text-gray-900 text-xs flex items-center gap-1.5">
                    <Percent className="w-3.5 h-3.5 text-blue-600" /> Bobot Nilai Ujian Campuran:
                  </span>
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                    (Number(draftMetadata.weight_pg ?? 70) + Number(draftMetadata.weight_essay ?? 30)) === 100
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      : 'bg-red-50 text-red-800 border-red-300'
                  }`}>
                    PG: {draftMetadata.weight_pg ?? 70}% + Esai: {draftMetadata.weight_essay ?? 30}% = {Number(draftMetadata.weight_pg ?? 70) + Number(draftMetadata.weight_essay ?? 30)}%
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex items-center gap-2 bg-blue-50/60 p-2 rounded-lg border border-blue-200">
                    <label className="text-xs font-bold text-blue-900 shrink-0">Bobot PG:</label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={draftMetadata.weight_pg ?? 70}
                      onChange={e => {
                        const val = Number(e.target.value);
                        setDraftMetadata({ ...draftMetadata, weight_pg: val, weight_essay: 100 - val });
                      }}
                      className="flex-1 accent-blue-600 cursor-pointer"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={draftMetadata.weight_pg ?? 70}
                      onChange={e => {
                        const val = Math.min(100, Math.max(0, Number(e.target.value)));
                        setDraftMetadata({ ...draftMetadata, weight_pg: val, weight_essay: 100 - val });
                      }}
                      className="w-14 p-1 bg-white border border-blue-300 rounded text-center text-xs font-bold text-blue-950"
                    />
                    <span className="text-xs font-bold text-gray-500">%</span>
                  </div>

                  <div className="flex items-center gap-2 bg-indigo-50/60 p-2 rounded-lg border border-indigo-200">
                    <label className="text-xs font-bold text-indigo-900 shrink-0">Bobot Esai:</label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={draftMetadata.weight_essay ?? 30}
                      onChange={e => {
                        const val = Number(e.target.value);
                        setDraftMetadata({ ...draftMetadata, weight_essay: val, weight_pg: 100 - val });
                      }}
                      className="flex-1 accent-indigo-600 cursor-pointer"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={draftMetadata.weight_essay ?? 30}
                      onChange={e => {
                        const val = Math.min(100, Math.max(0, Number(e.target.value)));
                        setDraftMetadata({ ...draftMetadata, weight_essay: val, weight_pg: 100 - val });
                      }}
                      className="w-14 p-1 bg-white border border-indigo-300 rounded text-center text-xs font-bold text-indigo-950"
                    />
                    <span className="text-xs font-bold text-gray-500">%</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Questions Items List */}
          <div className="p-6 space-y-6">
            {generatedQuestions.map((q: any, idx: number) => {
              const isEditingThis = editingQuestionIdx === idx;

              return (
                <div 
                  key={idx} 
                  className={`p-5 rounded-2xl border transition-all ${
                    isEditingThis 
                      ? 'bg-blue-50/70 border-blue-400 shadow-md ring-2 ring-blue-200' 
                      : 'bg-gray-50/80 border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        q.type === 'pg' ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'
                      }`}>
                        {q.type === 'pg' ? 'Pilihan Ganda' : 'Esai'}
                      </span>
                      {(() => {
                        const dMeta = getDifficultyBadgeMeta(q.difficulty);
                        const pts = Number(q.points) > 0 ? Number(q.points) : 10;
                        return (
                          <>
                            <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${dMeta.badgeClass}`}>
                              {dMeta.label}
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-200/80 text-slate-800 tabular-nums">
                              {pts} Poin
                            </span>
                          </>
                        );
                      })()}
                      <span className="font-bold text-gray-900 text-sm">Butir Soal #{idx + 1}</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => moveQuestion(idx, 'up')}
                        disabled={idx === 0}
                        className="p-1.5 text-gray-500 hover:bg-gray-200 rounded-lg disabled:opacity-30"
                        title="Geser ke Atas"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveQuestion(idx, 'down')}
                        disabled={idx === generatedQuestions.length - 1}
                        className="p-1.5 text-gray-500 hover:bg-gray-200 rounded-lg disabled:opacity-30"
                        title="Geser ke Bawah"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateQuestion(idx)}
                        className="p-1.5 text-blue-600 hover:bg-blue-100 rounded-lg"
                        title="Duplikasi Soal"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingQuestionIdx(isEditingThis ? null : idx)}
                        className="px-2.5 py-1 text-xs text-blue-700 bg-blue-100 hover:bg-blue-200 rounded-lg font-bold flex items-center gap-1 transition"
                      >
                        <Edit2 className="w-3.5 h-3.5" /> {isEditingThis ? 'Selesai Edit' : 'Edit Soal'}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeQuestion(idx)}
                        className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition"
                        title="Hapus Butir Soal"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isEditingThis ? (
                    /* Inline Editing Mode */
                    <div className="space-y-4 pt-2">
                      <div className="grid sm:grid-cols-6 gap-3">
                        <div className="sm:col-span-3 space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="block text-xs font-bold text-gray-700">Teks Pertanyaan</label>
                            <label className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-md text-[11px] font-bold cursor-pointer transition">
                              <ImageIcon className="w-3 h-3" />
                              <span>{q.questionImage ? 'Ganti Gambar Soal' : '+ Gambar Soal'}</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={e => {
                                  const f = e.target.files?.[0];
                                  handleImageUploadForQuestionList(f, url => {
                                    const updated = [...generatedQuestions];
                                    updated[idx].questionImage = url;
                                    setGeneratedQuestions(updated);
                                  });
                                  e.target.value = '';
                                }}
                                className="hidden"
                              />
                            </label>
                          </div>
                          <textarea
                            rows={3}
                            value={q.question}
                            onChange={e => {
                              const updated = [...generatedQuestions];
                              updated[idx].question = e.target.value;
                              setGeneratedQuestions(updated);
                            }}
                            placeholder="Ketik teks pertanyaan (boleh dikosongkan jika soal berbentuk gambar)..."
                            className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 font-medium"
                          />
                          {q.questionImage && (
                            <div className="relative inline-block p-2 bg-white border border-gray-200 rounded-xl">
                              <img
                                src={q.questionImage}
                                alt={`Gambar Soal ${idx + 1}`}
                                className="max-h-44 max-w-full object-contain rounded-lg"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = [...generatedQuestions];
                                  delete updated[idx].questionImage;
                                  delete updated[idx].questionImages;
                                  setGeneratedQuestions(updated);
                                }}
                                className="absolute -top-2 -right-2 w-6 h-6 bg-red-600 text-white rounded-full flex items-center justify-center shadow hover:bg-red-700"
                                title="Hapus gambar soal"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">Tipe Soal</label>
                          <select
                            value={q.type}
                            onChange={e => {
                              const updated = [...generatedQuestions];
                              updated[idx].type = e.target.value;
                              if (e.target.value === 'pg' && (!updated[idx].options || updated[idx].options.length === 0)) {
                                updated[idx].options = ['Pilihan A', 'Pilihan B', 'Pilihan C', 'Pilihan D'];
                                updated[idx].answer = 'A';
                              }
                              setGeneratedQuestions(updated);
                            }}
                            className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-xs font-bold"
                          >
                            <option value="pg">Pilihan Ganda (PG)</option>
                            <option value="essay">Esai</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">Kesukaran</label>
                          <select
                            value={normalizeDifficultyValue(q.difficulty, 'sedang')}
                            onChange={e => {
                              const nextDiff = normalizeDifficultyValue(e.target.value, 'sedang');
                              const updated = [...generatedQuestions];
                              updated[idx].difficulty = nextDiff;
                              updated[idx].points = difficultyConfig[nextDiff].points;
                              setGeneratedQuestions(updated);
                            }}
                            className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-xs font-bold"
                          >
                            <option value="mudah">Mudah</option>
                            <option value="sedang">Sedang</option>
                            <option value="sukar">Sukar (HOTS)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">Poin Soal</label>
                          <input
                            type="number"
                            min={1}
                            max={1000}
                            value={Number(q.points) > 0 ? Number(q.points) : 10}
                            onChange={e => {
                              const updated = [...generatedQuestions];
                              updated[idx].points = Math.max(1, Number(e.target.value) || 1);
                              setGeneratedQuestions(updated);
                            }}
                            className="w-full p-2.5 bg-white border border-gray-300 rounded-xl text-xs font-bold text-center tabular-nums"
                          />
                        </div>
                      </div>

                      {q.type === 'pg' && (
                        <div className="space-y-2.5 bg-white p-3.5 rounded-xl border border-gray-200">
                          <div className="flex flex-wrap justify-between items-center gap-2 mb-1">
                            <label className="block text-xs font-bold text-gray-700">
                              Pilihan Jawaban ({q.options?.length || 0} Opsi) & Kunci (Klik huruf untuk menetapkan Kunci)
                            </label>
                            <div className="flex items-center gap-1.5">
                              {[3, 4, 5].map(num => (
                                <button
                                  key={num}
                                  type="button"
                                  onClick={() => {
                                    const updated = [...generatedQuestions];
                                    updated[idx].options = normalizeOptionsCount(updated[idx].options, num);
                                    const maxL = String.fromCharCode(65 + num - 1);
                                    if (updated[idx].answer > maxL) {
                                      updated[idx].answer = 'A';
                                    }
                                    setGeneratedQuestions(updated);
                                  }}
                                  className={`px-2 py-0.5 rounded text-[11px] font-bold border transition ${
                                    (q.options?.length || 0) === num
                                      ? 'bg-blue-600 text-white border-blue-600'
                                      : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                                  }`}
                                >
                                  {num} Opsi (A-{String.fromCharCode(65 + num - 1)})
                                </button>
                              ))}
                              {(q.options?.length || 0) < 5 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = [...generatedQuestions];
                                    const currentOpts = updated[idx].options || [];
                                    updated[idx].options = [...currentOpts, `Pilihan ${String.fromCharCode(65 + currentOpts.length)}`];
                                    setGeneratedQuestions(updated);
                                  }}
                                  className="text-xs font-bold text-blue-600 hover:text-blue-800 ml-1"
                                >
                                  + Tambah Opsi
                                </button>
                              )}
                            </div>
                          </div>

                          {q.options?.map((opt: string, oIdx: number) => {
                            const letter = String.fromCharCode(65 + oIdx);
                            const isCorrect = q.answer === letter;
                            const optImg = Array.isArray(q.optionImages) ? q.optionImages[oIdx] : '';

                            return (
                              <div key={oIdx} className="space-y-1.5">
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const updated = [...generatedQuestions];
                                      updated[idx].answer = letter;
                                      setGeneratedQuestions(updated);
                                    }}
                                    className={`w-8 h-8 rounded-lg font-bold text-xs flex items-center justify-center transition shrink-0 ${
                                      isCorrect ? 'bg-green-600 text-white shadow-sm ring-2 ring-green-300' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                    }`}
                                    title={`Jadikan ${letter} sebagai Kunci Jawaban`}
                                  >
                                    {letter}
                                  </button>
                                  <input
                                    type="text"
                                    value={opt}
                                    onChange={e => {
                                      const updated = [...generatedQuestions];
                                      updated[idx].options[oIdx] = e.target.value;
                                      setGeneratedQuestions(updated);
                                    }}
                                    className="flex-1 p-2 bg-gray-50 border border-gray-300 rounded-lg text-sm"
                                    placeholder={optImg ? `Teks opsional untuk gambar ${letter}` : `Pilihan ${letter}`}
                                  />
                                  <label
                                    className="p-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg cursor-pointer shrink-0 transition"
                                    title={`Upload gambar untuk pilihan ${letter}`}
                                  >
                                    <ImageIcon className="w-4 h-4" />
                                    <input
                                      type="file"
                                      accept="image/*"
                                      onChange={e => {
                                        const f = e.target.files?.[0];
                                        handleImageUploadForQuestionList(f, url => {
                                          const updated = [...generatedQuestions];
                                          const imgs = Array.isArray(updated[idx].optionImages)
                                            ? [...updated[idx].optionImages]
                                            : Array(updated[idx].options.length).fill('');
                                          imgs[oIdx] = url;
                                          updated[idx].optionImages = imgs;
                                          setGeneratedQuestions(updated);
                                        });
                                        e.target.value = '';
                                      }}
                                      className="hidden"
                                    />
                                  </label>
                                  {isCorrect && (
                                    <span className="text-xs font-bold text-green-700 flex items-center shrink-0">
                                      <Check className="w-3.5 h-3.5 mr-1" /> Kunci
                                    </span>
                                  )}
                                  {q.options.length > 2 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const updated = [...generatedQuestions];
                                        updated[idx].options = updated[idx].options.filter((_: any, oi: number) => oi !== oIdx);
                                        if (Array.isArray(updated[idx].optionImages)) {
                                          updated[idx].optionImages = updated[idx].optionImages.filter((_: any, oi: number) => oi !== oIdx);
                                        }
                                        setGeneratedQuestions(updated);
                                      }}
                                      className="p-1 text-gray-400 hover:text-red-500 rounded"
                                      title="Hapus opsi ini"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                                {optImg && (
                                  <div className="ml-10 relative inline-block p-1.5 bg-gray-50 border border-gray-200 rounded-lg">
                                    <img src={optImg} alt={`Gambar Opsi ${letter}`} className="max-h-28 max-w-full object-contain rounded" />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const updated = [...generatedQuestions];
                                        if (Array.isArray(updated[idx].optionImages)) {
                                          const imgs = [...updated[idx].optionImages];
                                          imgs[oIdx] = '';
                                          updated[idx].optionImages = imgs;
                                        }
                                        setGeneratedQuestions(updated);
                                      }}
                                      className="absolute -top-2 -right-2 w-5 h-5 bg-red-600 text-white rounded-full flex items-center justify-center shadow hover:bg-red-700"
                                      title={`Hapus gambar opsi ${letter}`}
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {q.type === 'essay' && (
                        <div>
                          <label className="block text-xs font-bold text-amber-800 mb-1">Kunci Jawaban Esai / Panduan Guru</label>
                          <textarea
                            rows={2}
                            value={q.answerKey || q.answer || ''}
                            onChange={e => {
                              const updated = [...generatedQuestions];
                              updated[idx].answerKey = e.target.value;
                              updated[idx].answer = e.target.value;
                              setGeneratedQuestions(updated);
                            }}
                            className="w-full p-2 bg-amber-50 border border-amber-200 rounded-lg text-xs"
                            placeholder="Tuliskan kunci/rubrik penilaian esai..."
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-bold text-gray-600 mb-1">Pembahasan / Penjelasan Singkat (Opsional)</label>
                        <input
                          type="text"
                          value={q.explanation || ''}
                          onChange={e => {
                            const updated = [...generatedQuestions];
                            updated[idx].explanation = e.target.value;
                            setGeneratedQuestions(updated);
                          }}
                          className="w-full p-2 bg-white border border-gray-300 rounded-lg text-xs"
                          placeholder="Penjelasan kenapa jawaban tersebut benar..."
                        />
                      </div>
                    </div>
                  ) : (
                    /* Read-Only Preview Mode */
                    <div>
                      {q.question && (
                        <p className="text-gray-900 font-medium mb-3 text-sm whitespace-pre-line">{q.question}</p>
                      )}
                      {(Array.isArray(q.questionImages) && q.questionImages.length > 0
                        ? q.questionImages
                        : q.questionImage
                        ? [q.questionImage]
                        : []
                      ).map((imgSrc: string, imIdx: number) => (
                        <div key={imIdx} className="mb-3">
                          <img
                            src={imgSrc}
                            alt={`Gambar Soal ${idx + 1}`}
                            className="max-h-64 max-w-full object-contain rounded-xl border border-gray-200 bg-white p-1"
                          />
                        </div>
                      ))}

                      {q.type === 'pg' && q.options && (
                        <div className="grid sm:grid-cols-2 gap-2.5 mb-2">
                          {q.options.map((opt: string, oIdx: number) => {
                            const letter = String.fromCharCode(65 + oIdx);
                            const isCorrect = q.answer === letter || q.answer === opt;
                            const optImg = Array.isArray(q.optionImages) ? q.optionImages[oIdx] : '';
                            return (
                              <div 
                                key={oIdx} 
                                className={`p-2.5 rounded-xl border text-xs font-medium flex items-start justify-between gap-2 ${
                                  isCorrect ? 'bg-green-100 border-green-300 text-green-950 font-bold' : 'bg-white border-gray-200 text-gray-700'
                                }`}
                              >
                                <div className="space-y-1.5 min-w-0">
                                  <div><strong className="mr-1.5">{letter}.</strong> {opt}</div>
                                  {optImg && (
                                    <img
                                      src={optImg}
                                      alt={`Gambar Opsi ${letter}`}
                                      className="max-h-28 max-w-full object-contain rounded-lg border border-gray-200 bg-white p-0.5"
                                    />
                                  )}
                                </div>
                                {isCorrect && <span className="text-xs text-green-700 font-extrabold shrink-0">✓ (Kunci)</span>}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {q.type === 'essay' && (
                        <div className="bg-amber-50 p-2.5 rounded-xl border border-amber-200 text-xs text-amber-900">
                          <span className="font-bold">Kunci Jawaban Esai:</span> {q.answerKey || q.answer || '-'}
                        </div>
                      )}

                      {q.explanation && (
                        <p className="text-[11px] text-gray-500 mt-2 bg-gray-100/70 p-2 rounded-lg">
                          💡 <strong>Pembahasan:</strong> {q.explanation}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Sticky Bottom Publish Button */}
          <div className="bg-gray-100 p-4 border-t border-gray-200 flex justify-between items-center flex-wrap gap-3">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-sm font-semibold text-gray-700">
                Total {generatedQuestions.length} Butir Soal Terbentuk (Draf)
              </span>
              <div className="flex items-center gap-2 text-xs bg-white px-3 py-1.5 rounded-xl border border-gray-300">
                <Clock className="w-3.5 h-3.5 text-blue-600" />
                <span className="font-semibold text-gray-700">Waktu Rilis:</span>
                <select
                  value={scheduleType}
                  onChange={e => setScheduleType(e.target.value as any)}
                  className="font-bold text-gray-900 bg-transparent text-xs cursor-pointer focus:outline-none"
                >
                  <option value="NOW">⚡ Sekarang</option>
                  <option value="SCHEDULED">📅 Terjadwal</option>
                </select>
                {scheduleType === 'SCHEDULED' && (
                  <input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={e => setScheduledAt(e.target.value)}
                    className="p-1 border border-gray-300 rounded text-xs font-bold bg-amber-50"
                  />
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={addManualQuestion}
                className="px-4 py-2.5 bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 rounded-xl font-bold text-xs transition"
              >
                + Tambah Butir
              </button>
              <button
                onClick={handlePublishTask}
                disabled={saving}
                className={`px-6 py-2.5 text-white font-extrabold rounded-xl shadow-md transition flex items-center disabled:opacity-50 text-sm ${
                  scheduleType === 'SCHEDULED'
                    ? 'bg-indigo-600 hover:bg-indigo-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {saving ? (
                  <Loader2 className="w-5 h-5 animate-spin mr-2" />
                ) : scheduleType === 'SCHEDULED' ? (
                  <Calendar className="w-5 h-5 mr-2" />
                ) : (
                  <Send className="w-5 h-5 mr-2" />
                )}
                {saving
                  ? 'Sedang Memproses...'
                  : scheduleType === 'SCHEDULED'
                  ? '📅 Jadwalkan Terbit Soal'
                  : '🚀 Terbitkan ke Siswa Sekarang'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Published Tasks List */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900 flex items-center">
              <FileText className="w-5 h-5 mr-2 text-blue-600" /> Daftar Soal & Tugas Terbit (Akun Anda)
            </h2>
            <p className="text-xs text-gray-500">
              Menampilkan daftar soal yang Anda buat. Bagikan <strong>Token Ujian</strong> (otomatis berganti setiap 30 menit) kepada siswa saat ujian dimulai.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 bg-indigo-50 text-indigo-700 text-xs font-bold rounded-lg border border-indigo-200 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
              Rotasi Token: {getTokenTimeRemaining(nowMs).formatted}
            </span>
            <span className="px-3 py-1 bg-blue-50 text-blue-700 text-xs font-bold rounded-lg border border-blue-100">
              Total: {tasks.length} Paket Soal
            </span>
          </div>
        </div>

        {tasks.length === 0 ? (
          <div className="text-center py-10 bg-gray-50 rounded-xl border border-dashed border-gray-200">
            <AlertCircle className="w-8 h-8 text-gray-400 mx-auto mb-2" />
            <p className="text-gray-600 font-medium text-sm">Anda belum menerbitkan paket soal pada akun ini.</p>
            <p className="text-gray-400 text-xs mt-1">Gunakan form di atas untuk meracik soal dengan AI dan klik tombol "Terbitkan".</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-gray-200">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 text-gray-700 font-bold border-b border-gray-200 uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-3 text-center w-10">No</th>
                  <th className="py-3 px-3 min-w-[180px]">Judul Paket Soal</th>
                  <th className="py-3 px-3">Mata Pelajaran</th>
                  <th className="py-3 px-3 whitespace-nowrap">Target Kelas</th>
                  <th className="py-3 px-3 whitespace-nowrap">Tipe & Butir</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Bobot (PG / Esai)</th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">KKM</th>
                  <th className="py-3 px-3 min-w-[120px] whitespace-nowrap">Token Ujian</th>
                  <th className="py-3 px-3 whitespace-nowrap">Status Rilis</th>
                  <th className="py-3 px-3 text-center min-w-[220px]">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {tasks.map((task, idx) => {
                  const questionCount = Array.isArray(task.content) ? task.content.length : 0;
                  const className = getClassName(task.class_id);
                  const pubTime = task.content?.[0]?.published_at || task.created_at;
                  const isFuture = pubTime && new Date(pubTime).getTime() > Date.now();
                  const currentToken = generateTaskToken(task.id, nowMs);
                  const isCopied = copiedTokenId === task.id;
                  const hasPg = Array.isArray(task.content) && task.content.some((q: any) => q.type === 'pg');
                  const hasEssay = Array.isArray(task.content) && task.content.some((q: any) => q.type === 'essay');
                  const wPg = task.weight_pg !== undefined && task.weight_pg !== null ? task.weight_pg : (hasPg && hasEssay ? 70 : hasPg ? 100 : 0);
                  const wEssay = task.weight_essay !== undefined && task.weight_essay !== null ? task.weight_essay : (hasPg && hasEssay ? 30 : hasEssay ? 100 : 0);

                  return (
                    <tr key={task.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-3 text-center font-bold text-gray-500">{idx + 1}</td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-gray-900 text-xs">{task.title}</div>
                        <div className="text-[10px] text-gray-500">
                          {new Date(task.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-semibold text-gray-800 whitespace-nowrap">
                        {task.subject_name || '-'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 bg-blue-50 text-blue-700 font-bold rounded border border-blue-100 text-[11px]">
                          Kelas {className}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-bold text-gray-800">
                          {task.type === 'pg' ? 'Pilihan Ganda' : task.type === 'essay' ? 'Esai' : 'Campuran'}
                        </span>
                        <span className="text-gray-500 text-[11px] ml-1">({questionCount} Soal)</span>
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {task.type === 'mixed' || (hasPg && hasEssay) ? (
                          <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 font-bold rounded border border-indigo-200 text-[11px]" title="Bobot PG : Bobot Esai">
                            {wPg}% : {wEssay}%
                          </span>
                        ) : task.type === 'pg' || (!hasEssay && hasPg) ? (
                          <span className="text-gray-500 text-[11px]">100% PG</span>
                        ) : (
                          <span className="text-gray-500 text-[11px]">100% Esai</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 font-bold rounded border border-emerald-200 text-[11px]">
                          {task.kkm !== undefined && task.kkm !== null ? task.kkm : 75}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-xs text-indigo-950 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                            {currentToken}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyToken(task.id, currentToken)}
                            className={`p-1 rounded text-xs transition ${
                              isCopied ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                            title="Salin Token Ujian"
                          >
                            {isCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {isFuture ? (
                          <span className="text-[10px] px-2 py-0.5 bg-amber-100 text-amber-900 font-bold rounded border border-amber-300 flex items-center gap-1">
                            <Clock className="w-3 h-3 text-amber-700" /> Terjadwal
                          </span>
                        ) : (
                          <span className="text-[10px] px-2 py-0.5 bg-emerald-100 text-emerald-800 font-bold rounded border border-emerald-200 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Terbit
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <Link
                            to={`/dashboard/monitoring?taskId=${task.id}`}
                            className="px-2 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-lg text-xs font-bold transition flex items-center gap-1"
                            title="Monitoring Ujian Siswa"
                          >
                            <Activity className="w-3.5 h-3.5" />
                            <span>Pantau</span>
                          </Link>
                          <button 
                            onClick={() => setSelectedTask({ ...task, className })}
                            className="p-1.5 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-lg text-xs font-semibold transition"
                            title="Lihat Butir Soal"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadTaskWord({ ...task, className })}
                            className="p-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 rounded-lg text-xs font-bold transition"
                            title="Download Naskah Soal Word (.docx)"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button 
                            onClick={() => setEditingExistingTask(JSON.parse(JSON.stringify(task)))}
                            className="p-1.5 bg-amber-50 text-amber-800 hover:bg-amber-100 rounded-lg text-xs font-semibold transition"
                            title="Edit Paket Soal"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button 
                            onClick={() => openRepublishModal(task)}
                            className="p-1.5 bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 rounded-lg text-xs font-bold transition"
                            title="Terbitkan ke Kelas Lain"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>
                          <button 
                            onClick={() => handleLoadTaskToDraft(task)}
                            className="p-1.5 bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200 rounded-lg text-xs font-bold transition"
                            title="Muat ke Draf"
                          >
                            <Layers className="w-3.5 h-3.5" />
                          </button>
                          <button 
                            onClick={() => handleDeleteTask(task.id)}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition"
                            title="Hapus Paket Soal"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Task Detail Modal */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between p-6 border-b border-gray-100 bg-blue-50">
              <div>
                <h3 className="text-lg font-bold text-blue-950">{selectedTask.title}</h3>
                <p className="text-xs text-blue-700">
                  Kelas {selectedTask.className || getClassName(selectedTask.class_id)} • {selectedTask.subject_name} • KKM: <span className="font-bold text-emerald-700">{selectedTask.kkm || 75}</span>
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    const t = selectedTask;
                    setSelectedTask(null);
                    openRepublishModal(t);
                  }}
                  className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-xs"
                  title="Gunakan paket soal ini untuk diterbitkan ke kelas lainnya"
                >
                  <Share2 className="w-3.5 h-3.5" /> Terbitkan ke Kelas Lain
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const t = selectedTask;
                    handleLoadTaskToDraft(t);
                  }}
                  className="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-xs"
                  title="Muat soal ke editor draf utama untuk modifikasi menyeluruh"
                >
                  <Layers className="w-3.5 h-3.5" /> Muat ke Draf
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const t = JSON.parse(JSON.stringify(selectedTask));
                    setSelectedTask(null);
                    setEditingExistingTask(t);
                  }}
                  className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-xs"
                  title="Edit paket soal ini"
                >
                  <Edit2 className="w-3.5 h-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadTaskWord(selectedTask)}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-xs"
                  title="Download Naskah Soal Lengkap (.docx)"
                >
                  <Download className="w-3.5 h-3.5" /> Download (.docx)
                </button>
                <button 
                  onClick={() => setSelectedTask(null)}
                  className="text-gray-400 hover:text-gray-600 p-2"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              {/* Token Ujian 30 Menit Banner in Modal */}
              {(() => {
                const modalToken = generateTaskToken(selectedTask.id, nowMs);
                const modalTimer = getTokenTimeRemaining(nowMs);
                const isModalCopied = copiedTokenId === `modal_${selectedTask.id}`;
                return (
                  <div className="p-4 bg-gradient-to-r from-indigo-900 via-blue-900 to-indigo-950 text-white rounded-2xl shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <KeyRound className="w-4 h-4 text-amber-400" />
                        <span className="text-xs font-bold uppercase tracking-wider text-indigo-200">
                          Token Ujian Siswa (Berubah Otomatis Setiap 30 Menit)
                        </span>
                      </div>
                      <p className="text-xs text-indigo-200">
                        Berikan token ini kepada siswa agar mereka dapat membuka dan mengerjakan soal.
                      </p>
                      <div className="flex items-center gap-2 text-[11px] text-amber-300 font-semibold pt-0.5">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Dilengkapi Sistem Anti-Buka Aplikasi Lain & Alarm Ujian</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 bg-white/10 border border-white/20 px-4 py-2.5 rounded-xl shrink-0">
                      <div className="text-center">
                        <div className="font-mono text-2xl font-black tracking-widest text-amber-300">
                          {modalToken}
                        </div>
                        <div className="text-[10px] text-indigo-200">
                          Reset dlm <strong>{modalTimer.formatted}</strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyToken(`modal_${selectedTask.id}`, modalToken)}
                        className="px-3 py-2 bg-white text-indigo-950 hover:bg-indigo-50 rounded-lg text-xs font-bold transition flex items-center gap-1"
                      >
                        {isModalCopied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                        {isModalCopied ? 'Tersalin' : 'Salin'}
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Publication Status Notice */}
              {(() => {
                const pubTime = selectedTask.content?.[0]?.published_at || selectedTask.created_at;
                const isFuture = pubTime && new Date(pubTime).getTime() > Date.now();
                return (
                  <div className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                    isFuture ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  }`}>
                    <div className="flex items-center gap-2.5">
                      <Clock className={`w-4 h-4 shrink-0 ${isFuture ? 'text-amber-600' : 'text-emerald-600'}`} />
                      <div>
                        <p className="font-bold">
                          {isFuture ? 'Status: Terjadwal (Belum Dibuka untuk Siswa)' : 'Status: Terbit Aktif (Dapat Dikerjakan Siswa)'}
                        </p>
                        <p className="text-[11px] opacity-80 mt-0.5">
                          Waktu Rilis: <strong>{new Date(pubTime).toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'short' })} WIB</strong>
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {Array.isArray(selectedTask.content) && selectedTask.content.map((q: any, idx: number) => (
                <div key={idx} className="p-4 bg-gray-50 rounded-xl border border-gray-200 text-sm">
                  <div className="flex items-center gap-2 flex-wrap mb-1.5">
                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${getDifficultyBadgeMeta(q.difficulty).badgeClass}`}>
                      {getDifficultyBadgeMeta(q.difficulty).label}
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-200/80 text-slate-800 tabular-nums">
                      {Number(q.points) > 0 ? Number(q.points) : 10} Poin
                    </span>
                  </div>
                  <p className="font-bold text-gray-900 mb-2">{idx + 1}. {q.question}</p>
                  {(Array.isArray(q.questionImages) && q.questionImages.length > 0
                    ? q.questionImages
                    : q.questionImage
                    ? [q.questionImage]
                    : []
                  ).map((imgSrc: string, imIdx: number) => (
                    <div key={imIdx} className="mb-2">
                      <img
                        src={imgSrc}
                        alt={`Gambar Soal ${idx + 1}`}
                        className="max-h-60 max-w-full object-contain rounded-lg border border-gray-200 bg-white p-1"
                      />
                    </div>
                  ))}
                  {q.type === 'pg' && q.options && (
                    <div className="space-y-1.5 pl-4">
                      {q.options.map((opt: string, oIdx: number) => {
                        const letter = String.fromCharCode(65 + oIdx);
                        const isCorrect = q.answer === letter || q.answer === opt;
                        const optImg = Array.isArray(q.optionImages) ? q.optionImages[oIdx] : '';
                        return (
                          <div key={oIdx} className={isCorrect ? 'font-bold text-green-700 bg-green-50 p-1.5 rounded' : 'text-gray-600'}>
                            <div>{letter}. {opt} {isCorrect ? '✓ (Kunci Jawaban)' : ''}</div>
                            {optImg && (
                              <img
                                src={optImg}
                                alt={`Gambar Opsi ${letter}`}
                                className="mt-1 max-h-28 max-w-full object-contain rounded border border-gray-200 bg-white p-0.5"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {q.type === 'essay' && (
                    <p className="text-xs text-amber-800 bg-amber-50 p-2 rounded mt-2">
                      <span className="font-bold">Kunci Jawaban:</span> {q.answerKey || q.answer}
                    </p>
                  )}
                  {q.explanation && (
                    <p className="text-xs text-gray-500 mt-2 bg-gray-100 p-2 rounded">
                      💡 <strong>Pembahasan:</strong> {q.explanation}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Edit Published Task Modal */}
      {editingExistingTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-3xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between p-6 border-b border-gray-100 bg-amber-50">
              <div>
                <h3 className="text-lg font-bold text-amber-950 flex items-center gap-2">
                  <Edit2 className="w-5 h-5 text-amber-600" /> Edit Paket Soal Terbit
                </h3>
                <p className="text-xs text-amber-700">Perbarui judul, mata pelajaran, target kelas, atau perbaiki butir soal yang telah terbit.</p>
              </div>
              <button 
                onClick={() => setEditingExistingTask(null)}
                className="text-gray-400 hover:text-gray-600 p-2"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 flex-1">
              <div className="grid md:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Judul Paket Soal</label>
                  <input
                    type="text"
                    value={editingExistingTask.title || ''}
                    onChange={e => setEditingExistingTask({ ...editingExistingTask, title: e.target.value })}
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Mata Pelajaran</label>
                  <input
                    type="text"
                    value={editingExistingTask.subject_name || ''}
                    onChange={e => setEditingExistingTask({ ...editingExistingTask, subject_name: e.target.value })}
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Target Kelas</label>
                  <select
                    value={editingExistingTask.class_id || ''}
                    onChange={e => setEditingExistingTask({ ...editingExistingTask, class_id: e.target.value })}
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm font-semibold"
                  >
                    {classes.map(c => (
                      <option key={c.id} value={c.id}>Kelas {c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">KKM (Minimal Tuntas)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={editingExistingTask.kkm !== undefined ? editingExistingTask.kkm : 75}
                    onChange={e => setEditingExistingTask({ ...editingExistingTask, kkm: Math.min(100, Math.max(0, Number(e.target.value))) })}
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm font-bold text-emerald-800"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-blue-600" /> Durasi Maksimal Ujian (Menit)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={360}
                    value={editingExistingTask.max_duration || editingExistingTask.duration || 60}
                    onChange={e => setEditingExistingTask({ ...editingExistingTask, max_duration: Math.max(1, Number(e.target.value)), duration: Math.max(1, Number(e.target.value)) })}
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm font-bold text-blue-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1 flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5 text-amber-600" /> Minimal Durasi Pengerjaan (Menit)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={editingExistingTask.max_duration || 360}
                    value={editingExistingTask.min_duration !== undefined ? editingExistingTask.min_duration : 15}
                    onChange={e => setEditingExistingTask({ ...editingExistingTask, min_duration: Math.max(0, Number(e.target.value)) })}
                    className="w-full p-2 border border-gray-300 rounded-lg text-sm font-bold text-amber-900"
                  />
                </div>
              </div>

              {/* Bobot PG & Esai pada Edit Paket Soal */}
              {editingExistingTask && (editingExistingTask.type === 'mixed' || (Array.isArray(editingExistingTask.content) && editingExistingTask.content.some((q: any) => q.type === 'pg') && editingExistingTask.content.some((q: any) => q.type === 'essay'))) && (
                <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-gray-900 text-xs flex items-center gap-1.5">
                      <Percent className="w-3.5 h-3.5 text-amber-700" /> Bobot Nilai Ujian (PG & Esai):
                    </span>
                    <span className="text-[11px] font-bold text-amber-900">
                      PG: {editingExistingTask.weight_pg ?? 70}% + Esai: {editingExistingTask.weight_essay ?? 30}% = {Number(editingExistingTask.weight_pg ?? 70) + Number(editingExistingTask.weight_essay ?? 30)}%
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex items-center gap-2 bg-white p-2 rounded-lg border border-amber-200">
                      <label className="text-xs font-bold text-blue-900 shrink-0">Bobot PG:</label>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={editingExistingTask.weight_pg ?? 70}
                        onChange={e => {
                          const val = Number(e.target.value);
                          setEditingExistingTask({ ...editingExistingTask, weight_pg: val, weight_essay: 100 - val });
                        }}
                        className="flex-1 accent-blue-600 cursor-pointer"
                      />
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={editingExistingTask.weight_pg ?? 70}
                        onChange={e => {
                          const val = Math.min(100, Math.max(0, Number(e.target.value)));
                          setEditingExistingTask({ ...editingExistingTask, weight_pg: val, weight_essay: 100 - val });
                        }}
                        className="w-14 p-1 bg-gray-50 border border-blue-300 rounded text-center text-xs font-bold text-blue-950"
                      />
                      <span className="text-xs font-bold text-gray-500">%</span>
                    </div>

                    <div className="flex items-center gap-2 bg-white p-2 rounded-lg border border-amber-200">
                      <label className="text-xs font-bold text-indigo-900 shrink-0">Bobot Esai:</label>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={editingExistingTask.weight_essay ?? 30}
                        onChange={e => {
                          const val = Number(e.target.value);
                          setEditingExistingTask({ ...editingExistingTask, weight_essay: val, weight_pg: 100 - val });
                        }}
                        className="flex-1 accent-indigo-600 cursor-pointer"
                      />
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={editingExistingTask.weight_essay ?? 30}
                        onChange={e => {
                          const val = Math.min(100, Math.max(0, Number(e.target.value)));
                          setEditingExistingTask({ ...editingExistingTask, weight_essay: val, weight_pg: 100 - val });
                        }}
                        className="w-14 p-1 bg-gray-50 border border-indigo-300 rounded text-center text-xs font-bold text-indigo-950"
                      />
                      <span className="text-xs font-bold text-gray-500">%</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Scheduled Publish Time Option in Edit Modal */}
              <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2">
                <label className="block text-xs font-bold text-amber-950 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-700" />
                  Waktu Diterbitkan ke Siswa (Jadwal Buka Soal)
                </label>
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <input
                    type="datetime-local"
                    value={(() => {
                      const pubTime = editingExistingTask.content?.[0]?.published_at || editingExistingTask.created_at;
                      if (!pubTime) return '';
                      const d = new Date(pubTime);
                      return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
                    })()}
                    onChange={e => {
                      const iso = e.target.value ? new Date(e.target.value).toISOString() : new Date().toISOString();
                      const updatedContent = (editingExistingTask.content || []).map((q: any) => ({
                        ...q,
                        published_at: iso
                      }));
                      setEditingExistingTask({ ...editingExistingTask, content: updatedContent });
                    }}
                    className="p-2 border border-amber-300 bg-white rounded-lg text-xs font-bold text-gray-900 focus:ring-2 focus:ring-amber-500"
                  />
                  <span className="text-[11px] text-amber-800">
                    {(() => {
                      const pubTime = editingExistingTask.content?.[0]?.published_at;
                      if (!pubTime) return 'Terbit otomatis segera.';
                      const isFuture = new Date(pubTime).getTime() > Date.now();
                      return isFuture 
                        ? '⏳ Soal terkunci dan akan aktif otomatis pada waktu di atas.' 
                        : '✅ Waktu terbit telah lewat / soal aktif sekarang.';
                    })()}
                  </span>
                </div>
              </div>

              {/* Questions Editor Inside Edit Modal */}
              <div className="space-y-4 pt-2 border-t border-gray-200">
                <div className="flex justify-between items-center">
                  <h4 className="font-bold text-gray-900 text-sm">Daftar Butir Pertanyaan ({editingExistingTask.content?.length || 0})</h4>
                  <button
                    type="button"
                    onClick={() => {
                      const newQ = {
                        type: 'pg',
                        difficulty: 'sedang',
                        points: difficultyConfig.sedang.points || 20,
                        question: 'Tulis pertanyaan baru...',
                        options: buildDefaultOptions(form.optionCount),
                        answer: 'A'
                      };
                      setEditingExistingTask({
                        ...editingExistingTask,
                        content: [...(editingExistingTask.content || []), newQ]
                      });
                    }}
                    className="text-xs font-bold text-amber-700 hover:text-amber-900 bg-amber-100 px-3 py-1.5 rounded-lg flex items-center gap-1"
                  >
                    <PlusCircle className="w-3.5 h-3.5" /> Tambah Butir Soal
                  </button>
                </div>

                {Array.isArray(editingExistingTask.content) && editingExistingTask.content.map((q: any, qIdx: number) => (
                  <div key={qIdx} className="bg-amber-50/40 p-4 rounded-xl border border-amber-200/70 space-y-3">
                    <div className="flex justify-between items-center flex-wrap gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-xs text-gray-700">Soal #{qIdx + 1} ({q.type === 'pg' ? 'Pilihan Ganda' : 'Esai'})</span>
                        <select
                          value={normalizeDifficultyValue(q.difficulty, 'sedang')}
                          onChange={e => {
                            const updated = [...editingExistingTask.content];
                            updated[qIdx].difficulty = normalizeDifficultyValue(e.target.value, 'sedang');
                            setEditingExistingTask({ ...editingExistingTask, content: updated });
                          }}
                          className="px-2 py-0.5 bg-white border border-amber-300 rounded-md text-[11px] font-bold text-gray-800"
                        >
                          <option value="mudah">Mudah</option>
                          <option value="sedang">Sedang</option>
                          <option value="sukar">Sukar (HOTS)</option>
                        </select>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={1}
                            max={1000}
                            value={Number(q.points) > 0 ? Number(q.points) : 10}
                            onChange={e => {
                              const updated = [...editingExistingTask.content];
                              updated[qIdx].points = Math.max(1, Number(e.target.value) || 1);
                              setEditingExistingTask({ ...editingExistingTask, content: updated });
                            }}
                            className="w-14 px-1.5 py-0.5 bg-white border border-amber-300 rounded-md text-[11px] font-bold text-center tabular-nums"
                          />
                          <span className="text-[11px] font-semibold text-gray-600">Poin</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const updated = editingExistingTask.content.filter((_: any, i: number) => i !== qIdx);
                          setEditingExistingTask({ ...editingExistingTask, content: updated });
                        }}
                        className="text-red-500 hover:text-red-700 p-1"
                        title="Hapus butir soal"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-gray-600">Pertanyaan</label>
                        <label className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded text-[11px] font-bold cursor-pointer">
                          <ImageIcon className="w-3 h-3" />
                          <span>{q.questionImage ? 'Ganti Gambar' : '+ Gambar'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={e => {
                              const f = e.target.files?.[0];
                              handleImageUploadForQuestionList(f, url => {
                                const updated = [...editingExistingTask.content];
                                updated[qIdx].questionImage = url;
                                setEditingExistingTask({ ...editingExistingTask, content: updated });
                              });
                              e.target.value = '';
                            }}
                            className="hidden"
                          />
                        </label>
                      </div>
                      <textarea
                        rows={2}
                        value={q.question}
                        onChange={e => {
                          const updated = [...editingExistingTask.content];
                          updated[qIdx].question = e.target.value;
                          setEditingExistingTask({ ...editingExistingTask, content: updated });
                        }}
                        className="w-full p-2 bg-white border border-gray-300 rounded-lg text-sm font-medium"
                      />
                      {q.questionImage && (
                        <div className="relative inline-block p-1.5 bg-white border border-gray-200 rounded-lg">
                          <img src={q.questionImage} alt={`Gambar Soal ${qIdx + 1}`} className="max-h-36 max-w-full object-contain rounded" />
                          <button
                            type="button"
                            onClick={() => {
                              const updated = [...editingExistingTask.content];
                              delete updated[qIdx].questionImage;
                              delete updated[qIdx].questionImages;
                              setEditingExistingTask({ ...editingExistingTask, content: updated });
                            }}
                            className="absolute -top-2 -right-2 w-5 h-5 bg-red-600 text-white rounded-full flex items-center justify-center shadow"
                            title="Hapus gambar soal"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>

                    {q.type === 'pg' && q.options && (
                      <div className="space-y-2 bg-white p-3 rounded-lg border border-gray-200">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="block text-xs font-bold text-gray-700">
                            Pilihan Jawaban ({q.options.length} Opsi - Klik huruf untuk kunci):
                          </label>
                          <div className="flex items-center gap-1">
                            {[3, 4, 5].map(num => (
                              <button
                                key={num}
                                type="button"
                                onClick={() => {
                                  const updated = [...editingExistingTask.content];
                                  updated[qIdx].options = normalizeOptionsCount(updated[qIdx].options, num);
                                  const maxL = String.fromCharCode(65 + num - 1);
                                  if (updated[qIdx].answer > maxL) {
                                    updated[qIdx].answer = 'A';
                                  }
                                  setEditingExistingTask({ ...editingExistingTask, content: updated });
                                }}
                                className={`px-2 py-0.5 rounded text-[10px] font-bold border transition ${
                                  q.options.length === num
                                    ? 'bg-amber-600 text-white border-amber-600'
                                    : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                                }`}
                              >
                                {num} Opsi
                              </button>
                            ))}
                          </div>
                        </div>
                        {q.options.map((opt: string, oIdx: number) => {
                          const letter = String.fromCharCode(65 + oIdx);
                          const isCorrect = q.answer === letter;
                          const optImg = Array.isArray(q.optionImages) ? q.optionImages[oIdx] : '';

                          return (
                            <div key={oIdx} className="space-y-1">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = [...editingExistingTask.content];
                                    updated[qIdx].answer = letter;
                                    setEditingExistingTask({ ...editingExistingTask, content: updated });
                                  }}
                                  className={`w-7 h-7 rounded text-xs font-bold shrink-0 ${
                                    isCorrect ? 'bg-green-600 text-white' : 'bg-gray-200 text-gray-700'
                                  }`}
                                >
                                  {letter}
                                </button>
                                <input
                                  type="text"
                                  value={opt}
                                  onChange={e => {
                                    const updated = [...editingExistingTask.content];
                                    updated[qIdx].options[oIdx] = e.target.value;
                                    setEditingExistingTask({ ...editingExistingTask, content: updated });
                                  }}
                                  className="flex-1 p-1.5 text-xs bg-gray-50 border border-gray-300 rounded"
                                />
                                <label
                                  className="p-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded cursor-pointer shrink-0"
                                  title={`Upload gambar opsi ${letter}`}
                                >
                                  <ImageIcon className="w-3.5 h-3.5" />
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={e => {
                                      const f = e.target.files?.[0];
                                      handleImageUploadForQuestionList(f, url => {
                                        const updated = [...editingExistingTask.content];
                                        const imgs = Array.isArray(updated[qIdx].optionImages)
                                          ? [...updated[qIdx].optionImages]
                                          : Array(updated[qIdx].options.length).fill('');
                                        imgs[oIdx] = url;
                                        updated[qIdx].optionImages = imgs;
                                        setEditingExistingTask({ ...editingExistingTask, content: updated });
                                      });
                                      e.target.value = '';
                                    }}
                                    className="hidden"
                                  />
                                </label>
                              </div>
                              {optImg && (
                                <div className="ml-9 relative inline-block p-1 bg-gray-50 border border-gray-200 rounded">
                                  <img src={optImg} alt={`Gambar Opsi ${letter}`} className="max-h-24 max-w-full object-contain rounded" />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const updated = [...editingExistingTask.content];
                                      if (Array.isArray(updated[qIdx].optionImages)) {
                                        const imgs = [...updated[qIdx].optionImages];
                                        imgs[oIdx] = '';
                                        updated[qIdx].optionImages = imgs;
                                        setEditingExistingTask({ ...editingExistingTask, content: updated });
                                      }
                                    }}
                                    className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-red-600 text-white rounded-full flex items-center justify-center"
                                    title={`Hapus gambar opsi ${letter}`}
                                  >
                                    <X className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {q.type === 'essay' && (
                      <div>
                        <label className="block text-xs font-bold text-amber-800 mb-1">Kunci Jawaban Esai:</label>
                        <textarea
                          rows={2}
                          value={q.answerKey || q.answer || ''}
                          onChange={e => {
                            const updated = [...editingExistingTask.content];
                            updated[qIdx].answerKey = e.target.value;
                            updated[qIdx].answer = e.target.value;
                            setEditingExistingTask({ ...editingExistingTask, content: updated });
                          }}
                          className="w-full p-2 bg-white border border-amber-200 rounded-lg text-xs"
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 bg-gray-50 border-t border-gray-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    const taskToRepublish = JSON.parse(JSON.stringify(editingExistingTask));
                    setEditingExistingTask(null);
                    openRepublishModal(taskToRepublish);
                  }}
                  className="px-3.5 py-2 bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-2xs"
                  title="Gunakan hasil editan ini untuk diterbitkan ke kelas lainnya"
                >
                  <Share2 className="w-3.5 h-3.5 text-purple-600" /> Terbitkan Salinan ke Kelas Lain...
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const taskToDraft = JSON.parse(JSON.stringify(editingExistingTask));
                    setEditingExistingTask(null);
                    handleLoadTaskToDraft(taskToDraft);
                  }}
                  className="px-3 py-2 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-2xs"
                  title="Pindahkan soal editan ini ke Editor Draf utama"
                >
                  <Layers className="w-3.5 h-3.5 text-sky-600" /> Muat ke Draf Utama
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingExistingTask(null)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-xl text-sm font-bold hover:bg-gray-100 transition"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={savingEditTask}
                  onClick={handleSaveEditedTask}
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-sm font-bold transition flex items-center gap-1.5 disabled:opacity-70 shadow-sm"
                >
                  {savingEditTask ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  {savingEditTask ? 'Menyimpan...' : 'Simpan Perubahan Paket Soal'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Re-Publish / Duplicate Task to Other Classes Modal */}
      {republishTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] border border-gray-200">
            <div className="flex items-center justify-between p-6 border-b border-purple-100 bg-gradient-to-r from-purple-900 via-indigo-900 to-purple-950 text-white">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                  <Share2 className="w-3.5 h-3.5" /> Duplikasi & Terbitkan Ulang
                </span>
                <h3 className="text-lg font-bold mt-1 flex items-center gap-2">
                  Terbitkan Paket Soal ke Kelas Lainnya
                </h3>
                <p className="text-xs text-purple-200 mt-0.5">
                  Gunakan paket soal yang sudah ada, sesuaikan judul atau butir soal bila perlu, lalu terbitkan ke kelas-kelas lain.
                </p>
              </div>
              <button 
                onClick={() => setRepublishTask(null)}
                className="text-white/70 hover:text-white p-2 rounded-lg hover:bg-white/10 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {/* Origin Information Card */}
              <div className="p-4 bg-purple-50/70 border border-purple-200 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-purple-950">Paket Asal:</span>
                    <span className="text-xs px-2.5 py-0.5 bg-white text-purple-800 font-bold rounded border border-purple-200 shadow-2xs">
                      Kelas {getClassName(republishTask.class_id)}
                    </span>
                    <span className="text-xs text-purple-800 font-medium">
                      · {republishTask.subject_name} · {republishQuestions.length} Butir Soal
                    </span>
                  </div>
                  <p className="text-xs text-purple-700 font-semibold">
                    "{republishTask.title}"
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleLoadTaskToDraft(republishTask)}
                  className="px-3 py-1.5 bg-white hover:bg-purple-100 text-purple-800 border border-purple-200 rounded-lg text-xs font-bold transition flex items-center gap-1 shrink-0 shadow-2xs"
                  title="Pindah ke editor draf utama bila ingin meracik lebih leluasa"
                >
                  <Layers className="w-3.5 h-3.5 text-purple-600" /> Buka di Editor Draf
                </button>
              </div>

              {/* Target Class Selection */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-bold text-gray-800 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-purple-600" />
                    <span>Pilih Target Kelas Tujuan Penerbitan ({republishClassIds.length} Dipilih)</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleSelectAllOtherClasses}
                    className="text-xs font-bold text-purple-700 hover:text-purple-900"
                  >
                    {republishClassIds.length > 0 ? 'Reset Pilihan' : '✓ Pilih Semua Kelas Lainnya'}
                  </button>
                </div>

                <div className="p-3 bg-gray-50 border border-gray-300 rounded-xl max-h-44 overflow-y-auto">
                  {classes.length === 0 ? (
                    <p className="text-xs text-gray-400 py-2 text-center">Belum ada daftar kelas.</p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {classes.map(c => {
                        const isOrigin = c.id === republishTask.class_id;
                        const isChecked = republishClassIds.includes(c.id);
                        return (
                          <label
                            key={c.id}
                            className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border text-xs cursor-pointer transition ${
                              isChecked
                                ? 'bg-purple-600 text-white font-bold border-purple-600 shadow-2xs'
                                : isOrigin
                                ? 'bg-purple-50 text-purple-900 border-purple-200 font-semibold'
                                : 'bg-white hover:bg-purple-50/50 text-gray-700 border-gray-200 font-medium'
                            }`}
                          >
                            <div className="flex items-center gap-2 truncate">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleRepublishClass(c.id)}
                                className="rounded border-gray-300 text-purple-600 focus:ring-purple-500 w-3.5 h-3.5"
                              />
                              <span className="truncate">Kelas {c.name}</span>
                            </div>
                            {isOrigin && (
                              <span className={`text-[10px] px-1.5 py-0.2 rounded shrink-0 font-bold ${
                                isChecked ? 'bg-purple-800 text-purple-100' : 'bg-purple-200 text-purple-800'
                              }`}>
                                Asal
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
                <p className="text-[11px] text-gray-500 mt-1">
                  Centang satu atau beberapa kelas lain yang akan menerima paket soal ini.
                </p>
              </div>

              {/* Title & Grading Settings */}
              <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-3">
                <div className="sm:col-span-2 md:col-span-2">
                  <label className="block text-xs font-bold text-gray-700 mb-1">Judul Paket Soal untuk Kelas Lain</label>
                  <input
                    type="text"
                    required
                    value={republishTitle}
                    onChange={e => setRepublishTitle(e.target.value)}
                    placeholder="Contoh: Penilaian Harian Matematika"
                    className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Mata Pelajaran</label>
                  <input
                    type="text"
                    readOnly
                    value={republishTask.subject_name || '-'}
                    className="w-full p-2 bg-gray-100 border border-gray-200 rounded-lg text-xs font-semibold text-gray-600 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">KKM (Minimal Tuntas)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={republishKkm}
                    onChange={e => setRepublishKkm(Math.min(100, Math.max(0, Number(e.target.value))))}
                    className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold text-emerald-800 focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-blue-600" /> Durasi Maksimal Ujian (Menit)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={360}
                    value={republishMaxDuration}
                    onChange={e => setRepublishMaxDuration(Math.max(1, Number(e.target.value)))}
                    className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold text-blue-900 focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1 flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5 text-amber-600" /> Minimal Durasi Pengerjaan (Menit)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={republishMaxDuration}
                    value={republishMinDuration}
                    onChange={e => setRepublishMinDuration(Math.max(0, Number(e.target.value)))}
                    className="w-full p-2 border border-gray-300 rounded-lg text-xs font-bold text-amber-900 focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              {/* Schedule Type */}
              <div className="p-3.5 bg-purple-50/50 border border-purple-200 rounded-xl space-y-2.5">
                <label className="block text-xs font-bold text-purple-950 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-purple-700" />
                  Waktu Diterbitkan ke Siswa
                </label>
                <div className="grid sm:grid-cols-2 gap-2 text-xs">
                  <label className={`p-2.5 rounded-lg border cursor-pointer transition flex items-center gap-2 ${
                    republishScheduleType === 'NOW' ? 'bg-white border-purple-600 shadow-2xs font-bold text-purple-950' : 'bg-white/80 border-gray-200 text-gray-700'
                  }`}>
                    <input
                      type="radio"
                      name="republishScheduleType"
                      checked={republishScheduleType === 'NOW'}
                      onChange={() => setRepublishScheduleType('NOW')}
                      className="text-purple-600 focus:ring-purple-500"
                    />
                    <span>⚡ Terbitkan Sekarang (Aktif Langsung)</span>
                  </label>
                  <label className={`p-2.5 rounded-lg border cursor-pointer transition flex items-center gap-2 ${
                    republishScheduleType === 'SCHEDULED' ? 'bg-white border-purple-600 shadow-2xs font-bold text-purple-950' : 'bg-white/80 border-gray-200 text-gray-700'
                  }`}>
                    <input
                      type="radio"
                      name="republishScheduleType"
                      checked={republishScheduleType === 'SCHEDULED'}
                      onChange={() => setRepublishScheduleType('SCHEDULED')}
                      className="text-purple-600 focus:ring-purple-500"
                    />
                    <span>📅 Jadwalkan Waktu Tertentu</span>
                  </label>
                </div>

                {republishScheduleType === 'SCHEDULED' && (
                  <div className="pt-2 flex flex-col sm:flex-row items-start sm:items-center gap-2">
                    <label className="text-[11px] font-bold text-gray-700">Pilih Jadwal Buka Soal:</label>
                    <input
                      type="datetime-local"
                      value={republishScheduledAt}
                      onChange={e => setRepublishScheduledAt(e.target.value)}
                      className="p-1.5 border border-purple-300 bg-white rounded-lg text-xs font-bold text-gray-900 focus:ring-2 focus:ring-purple-500"
                    />
                  </div>
                )}
              </div>

              {/* Collapsible Questions Preview & Editor */}
              <div className="border border-gray-200 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowRepublishQuestionEditor(!showRepublishQuestionEditor)}
                  className="w-full p-3.5 bg-gray-50 hover:bg-gray-100 flex items-center justify-between text-xs font-bold text-gray-800 transition"
                >
                  <span className="flex items-center gap-2">
                    <Edit2 className="w-3.5 h-3.5 text-purple-600" />
                    Review & Sesuaikan Butir Soal ({republishQuestions.length} Soal)
                  </span>
                  <div className="flex items-center gap-2 text-purple-700">
                    <span>{showRepublishQuestionEditor ? 'Tutup Editor Soal' : 'Klik untuk Mengedit Soal'}</span>
                    {showRepublishQuestionEditor ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </div>
                </button>

                {showRepublishQuestionEditor && (
                  <div className="p-4 bg-white space-y-4 max-h-96 overflow-y-auto">
                    <div className="flex justify-between items-center pb-2 border-b border-gray-100">
                      <span className="text-xs text-gray-500">Anda dapat mengubah redaksi soal atau kunci jawaban sebelum diterbitkan ke kelas lain.</span>
                      <button
                        type="button"
                        onClick={() => {
                          const newQ = {
                            type: republishTask.type === 'essay' ? 'essay' : 'pg',
                            difficulty: 'sedang',
                            points: difficultyConfig.sedang.points || 20,
                            question: 'Tulis pertanyaan baru...',
                            options: republishTask.type === 'essay' ? [] : buildDefaultOptions(form.optionCount),
                            answer: 'A'
                          };
                          setRepublishQuestions([...republishQuestions, newQ]);
                        }}
                        className="text-xs font-bold text-purple-700 hover:text-purple-900 bg-purple-50 px-2.5 py-1 rounded-lg flex items-center gap-1"
                      >
                        <PlusCircle className="w-3.5 h-3.5" /> + Tambah Soal
                      </button>
                    </div>

                    {republishQuestions.map((q: any, qIdx: number) => (
                      <div key={qIdx} className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-2 text-xs">
                        <div className="flex justify-between items-center flex-wrap gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-gray-700">Soal #{qIdx + 1} ({q.type === 'pg' ? 'Pilihan Ganda' : 'Esai'})</span>
                            <select
                              value={normalizeDifficultyValue(q.difficulty, 'sedang')}
                              onChange={e => {
                                const updated = [...republishQuestions];
                                updated[qIdx].difficulty = normalizeDifficultyValue(e.target.value, 'sedang');
                                setRepublishQuestions(updated);
                              }}
                              className="px-2 py-0.5 bg-white border border-gray-300 rounded-md text-[11px] font-bold text-gray-800"
                            >
                              <option value="mudah">Mudah</option>
                              <option value="sedang">Sedang</option>
                              <option value="sukar">Sukar (HOTS)</option>
                            </select>
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={1}
                                max={1000}
                                value={Number(q.points) > 0 ? Number(q.points) : 10}
                                onChange={e => {
                                  const updated = [...republishQuestions];
                                  updated[qIdx].points = Math.max(1, Number(e.target.value) || 1);
                                  setRepublishQuestions(updated);
                                }}
                                className="w-14 px-1.5 py-0.5 bg-white border border-gray-300 rounded-md text-[11px] font-bold text-center tabular-nums"
                              />
                              <span className="text-[11px] font-semibold text-gray-600">Poin</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const updated = republishQuestions.filter((_: any, i: number) => i !== qIdx);
                              setRepublishQuestions(updated);
                            }}
                            className="text-red-500 hover:text-red-700 p-1"
                            title="Hapus butir soal"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-semibold text-gray-600 mb-0.5">Pertanyaan</label>
                          <textarea
                            rows={2}
                            value={q.question}
                            onChange={e => {
                              const updated = [...republishQuestions];
                              updated[qIdx].question = e.target.value;
                              setRepublishQuestions(updated);
                            }}
                            className="w-full p-2 bg-white border border-gray-300 rounded-lg text-xs"
                          />
                          {q.questionImage && (
                            <img src={q.questionImage} alt={`Gambar Soal ${qIdx + 1}`} className="max-h-32 max-w-full object-contain rounded border border-gray-200 bg-white p-1" />
                          )}
                        </div>

                        {q.type === 'pg' && Array.isArray(q.options) && (
                          <div className="space-y-1.5 bg-white p-2.5 rounded-lg border border-gray-200">
                            <label className="block text-[11px] font-bold text-gray-700 mb-1">
                              Pilihan Jawaban (Klik tombol huruf untuk menentukan Kunci Jawaban):
                            </label>
                            {q.options.map((opt: string, oIdx: number) => {
                              const letter = String.fromCharCode(65 + oIdx);
                              const isCorrect = q.answer === letter;
                              const optImg = Array.isArray(q.optionImages) ? q.optionImages[oIdx] : '';
                              return (
                                <div key={oIdx} className="space-y-1">
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const updated = [...republishQuestions];
                                        updated[qIdx].answer = letter;
                                        setRepublishQuestions(updated);
                                      }}
                                      className={`w-6 h-6 rounded text-xs font-bold shrink-0 ${
                                        isCorrect ? 'bg-green-600 text-white' : 'bg-gray-200 text-gray-700'
                                      }`}
                                      title={`Jadikan ${letter} sebagai Kunci Jawaban`}
                                    >
                                      {letter}
                                    </button>
                                    <input
                                      type="text"
                                      value={opt}
                                      onChange={e => {
                                        const updated = [...republishQuestions];
                                        updated[qIdx].options[oIdx] = e.target.value;
                                        setRepublishQuestions(updated);
                                      }}
                                      className="flex-1 p-1 text-xs bg-gray-50 border border-gray-300 rounded"
                                    />
                                  </div>
                                  {optImg && (
                                    <img src={optImg} alt={`Gambar Opsi ${letter}`} className="ml-8 max-h-20 max-w-full object-contain rounded border border-gray-200 bg-white p-0.5" />
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {q.type === 'essay' && (
                          <div>
                            <label className="block text-[11px] font-bold text-amber-800 mb-0.5">Kunci Jawaban Esai:</label>
                            <textarea
                              rows={2}
                              value={q.answerKey || q.answer || ''}
                              onChange={e => {
                                const updated = [...republishQuestions];
                                updated[qIdx].answerKey = e.target.value;
                                updated[qIdx].answer = e.target.value;
                                setRepublishQuestions(updated);
                              }}
                              className="w-full p-2 bg-white border border-amber-200 rounded-lg text-xs"
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 bg-gray-50 border-t border-gray-200 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => handleLoadTaskToDraft(republishTask)}
                className="px-3.5 py-2 text-purple-700 hover:bg-purple-50 border border-purple-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                title="Buka seluruh butir soal di editor draf utama"
              >
                <Layers className="w-4 h-4 text-purple-600" /> Buka di Draf Utama
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRepublishTask(null)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-xl text-sm font-bold hover:bg-gray-100 transition"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={savingRepublish || republishClassIds.length === 0}
                  onClick={handleExecuteRepublish}
                  className="px-5 py-2.5 bg-purple-700 hover:bg-purple-800 text-white rounded-xl text-sm font-extrabold transition flex items-center gap-2 disabled:opacity-50 shadow-md"
                >
                  {savingRepublish ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  {savingRepublish
                    ? 'Menerbitkan...'
                    : `Terbitkan ke ${republishClassIds.length} Kelas Terpilih`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Import Soal dari Word & Template Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] border border-gray-200">
            <div className="p-6 bg-gradient-to-r from-indigo-900 to-blue-900 text-white flex items-center justify-between gap-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" /> Import Soal Manual & Template Word
                </span>
                <h3 className="text-lg font-bold mt-1">Import Paket Soal dari Microsoft Word (.docx / .doc)</h3>
                <p className="text-xs text-blue-200 mt-0.5">
                  Unduh template Word siap pakai atau unggah file soal Word Anda untuk langsung masuk ke Draf Soal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="text-white/70 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {/* Step 1: Download Template & Option Count */}
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h4 className="font-bold text-emerald-950 text-sm flex items-center gap-1.5">
                    <Download className="w-4 h-4 text-emerald-600" />
                    1. Unduh Template Tabel Word (.docx) — 1 Tabel = 1 Soal
                  </h4>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    Template sudah memakai format tabel per soal (baris <strong>TS</strong>, <strong>Kesukaran: Mudah / Sedang / Sukar</strong>, <strong>KJ</strong>, <strong>ABS</strong>, nomor soal, dan <strong>{form.optionCount} Opsi A–{String.fromCharCode(65 + form.optionCount - 1)}</strong>).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadWordTemplate}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center gap-1.5 shrink-0"
                >
                  <Download className="w-4 h-4" /> Download Template Tabel
                </button>
              </div>

              {/* Step 2: Upload Word File */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-gray-800 uppercase tracking-wider">
                  2. Pilih File Microsoft Word (.docx / .doc / .txt)
                </label>
                <label className="flex flex-col items-center justify-center p-5 border-2 border-dashed border-indigo-300 bg-indigo-50/50 hover:bg-indigo-50 rounded-xl cursor-pointer transition text-center">
                  <Upload className="w-7 h-7 text-indigo-600 mb-2" />
                  <span className="text-sm font-bold text-indigo-950">
                    {importingFile
                      ? 'Sedang membaca dokumen Word...'
                      : importFileName
                      ? `File Terbaca: ${importFileName}`
                      : 'Klik untuk Pilih File Soal Word (.docx / .doc)'}
                  </span>
                  <span className="text-xs text-gray-500 mt-1">
                    Mendukung Template Tabel Soal SMAN 21 Garut (termasuk soal & pilihan berbentuk gambar) maupun teks bernomor standar.
                  </span>
                  <input
                    type="file"
                    accept=".docx,.doc,.txt"
                    onChange={handleWordFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Step 3: Preview / Paste Text */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="block text-xs font-bold text-gray-800 uppercase tracking-wider">
                    3. Pratinjau Isi Soal / Tempel Tabel Langsung dari Word
                  </label>
                  <div className="flex items-center gap-2">
                    {Object.keys(importImageMap).length > 0 && (
                      <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                        <ImageIcon className="w-3 h-3" /> {Object.keys(importImageMap).length} Gambar Terbaca
                      </span>
                    )}
                    <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded border border-indigo-200">
                      Terdeteksi: {parseQuestionsFromText(importRawText, form.optionCount, importImageMap).length} Butir Soal
                    </span>
                  </div>
                </div>
                {Object.keys(importImageMap).length > 0 && (
                  <div className="p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                    <p className="text-[11px] font-semibold text-emerald-900 mb-2">
                      Gambar dari Word terdeteksi otomatis (ditandai token <code className="bg-white px-1 rounded border border-emerald-200">[[GAMBAR:...]]</code> di pratinjau):
                    </p>
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      {Object.entries(importImageMap).map(([tokenId, src]) => (
                        <div key={tokenId} className="shrink-0 bg-white border border-emerald-200 rounded-lg p-1 text-center">
                          <img src={src} alt={tokenId} className="h-12 w-16 object-contain rounded" />
                          <span className="block text-[9px] font-mono text-gray-500 mt-0.5">{tokenId}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <textarea
                  rows={8}
                  value={importRawText}
                  onChange={e => setImportRawText(e.target.value)}
                  placeholder={`Contoh Format Tabel (bisa copy-paste langsung dari tabel Word):\nTS | PG\nKesukaran | Mudah\nKJ | B\nABS | \n1. | Apa kepanjangan dari SDLC dalam konteks Informatika?\nA | System Development Life Cycle\nB | Software Development Life Cycle\nC | Software Data Life Cycle\nD | System Design Life Cycle\nE | Standard Development Life Cycle\n\nTS | ESAI\nKesukaran | Sukar\nKJ | Siswa menjelaskan definisi serta minimal 2 contoh nyata.\nABS | \n2. | Jelaskan konsep utama materi yang dipelajari!`}
                  className="w-full p-3 bg-gray-50 border border-gray-300 rounded-xl text-xs font-mono leading-relaxed focus:bg-white focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {generatedQuestions && generatedQuestions.length > 0 && (
                <div className="flex items-center gap-4 p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                  <span className="font-bold text-gray-700">Mode Import ke Draf:</span>
                  <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-gray-800">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'append'}
                      onChange={() => setImportMode('append')}
                      className="text-indigo-600"
                    />
                    <span>Tambahkan ke {generatedQuestions.length} soal draf saat ini</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-gray-800">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'replace'}
                      onChange={() => setImportMode('replace')}
                      className="text-indigo-600"
                    />
                    <span>Ganti dengan soal hasil import baru</span>
                  </label>
                </div>
              )}
            </div>

            <div className="p-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="px-4 py-2 text-gray-600 font-semibold hover:bg-gray-200 rounded-xl text-sm transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleProcessWordImport}
                className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-sm transition flex items-center gap-2 shadow-sm"
              >
                <CheckCircle2 className="w-4 h-4" /> Proses & Masukkan ke Draf Soal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
