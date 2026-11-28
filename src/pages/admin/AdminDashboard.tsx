import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { Users, GraduationCap, BookOpen, Shield, Lock, Activity, ArrowRight } from 'lucide-react';

export default function AdminDashboard() {
  const [counts, setCounts] = useState({
    admin: 0,
    guru: 0,
    siswa: 0,
    kelas: 0,
    terkunci: 0
  });

  useEffect(() => {
    async function fetchCounts() {
      const getCount = async (table: string, filter?: { column: string, value: string | boolean }) => {
        let query = supabase.from(table).select('id', { count: 'exact', head: true });
        if (filter) query = query.eq(filter.column, filter.value);
        const { count } = await query;
        return count || 0;
      };

      const [admin, guru, siswa, kelas, lockedUsers, lockedSubs] = await Promise.all([
        getCount('users', { column: 'role', value: 'admin' }),
        getCount('users', { column: 'role', value: 'guru' }),
        getCount('users', { column: 'role', value: 'siswa' }),
        getCount('classes'),
        getCount('users', { column: 'is_exam_locked', value: true }),
        getCount('task_submissions', { column: 'is_locked', value: true })
      ]);

      setCounts({ admin, guru, siswa, kelas, terkunci: Math.max(lockedUsers, lockedSubs) });
    }

    fetchCounts();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Dashboard Admin</h1>
        <p className="text-gray-500 mt-1">Ringkasan data SMAN 21 Garut.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        <StatCard title="Total Admin" count={counts.admin} icon={Shield} color="blue" />
        <StatCard title="Total Guru" count={counts.guru} icon={Users} color="green" />
        <StatCard title="Total Siswa" count={counts.siswa} icon={GraduationCap} color="purple" />
        <StatCard title="Total Kelas" count={counts.kelas} icon={BookOpen} color="orange" />
      </div>

      <div className={`rounded-2xl p-5 md:p-6 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs ${
        counts.terkunci > 0
          ? 'bg-red-50 border-red-200'
          : 'bg-white border-gray-200'
      }`}>
        <div className="flex items-start sm:items-center gap-3.5">
          <div className={`p-3 rounded-xl shrink-0 ${
            counts.terkunci > 0 ? 'bg-red-600 text-white' : 'bg-blue-50 text-blue-600'
          }`}>
            {counts.terkunci > 0 ? <Lock className="w-6 h-6" /> : <Activity className="w-6 h-6" />}
          </div>
          <div>
            <h2 className={`text-base font-bold ${counts.terkunci > 0 ? 'text-red-900' : 'text-gray-900'}`}>
              {counts.terkunci > 0
                ? `${counts.terkunci} Siswa Terdeteksi Terkunci di Monitoring Ujian`
                : 'Monitoring Ujian & Reset Siswa Terkunci'}
            </h2>
            <p className={`text-xs sm:text-sm mt-0.5 ${counts.terkunci > 0 ? 'text-red-700' : 'text-gray-500'}`}>
              {counts.terkunci > 0
                ? 'Buka menu Monitoring Ujian untuk mereset login siswa terkunci tanpa menghapus jawaban yang sudah tersimpan.'
                : 'Pantau seluruh ujian guru dan reset akun siswa yang terkunci atau terkendala sesi login.'}
            </p>
          </div>
        </div>

        <Link
          to="/dashboard/monitoring"
          className={`px-4 py-2.5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 transition shadow-xs ${
            counts.terkunci > 0
              ? 'bg-red-600 hover:bg-red-700 text-white'
              : 'bg-blue-600 hover:bg-blue-700 text-white'
          }`}
        >
          <span>Buka Monitoring</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      <div className="bg-blue-50 border border-blue-100 rounded-2xl p-6 md:p-8 text-center mt-8">
        <h2 className="text-xl font-bold text-blue-900 mb-2">Selamat Datang di Portal Administrator</h2>
        <p className="text-blue-700 max-w-2xl mx-auto">
          Gunakan menu di samping (atau tombol menu di layar kecil) untuk mengelola data master seperti Guru, Siswa, Kelas, Monitoring Ujian, dan Pengaturan Aplikasi. Semua fitur telah dioptimalkan untuk performa tinggi dan kuota minimal.
        </p>
      </div>
    </div>
  );
}

function StatCard({ title, count, icon: Icon, color }: { title: string, count: string | number, icon: any, color: string }) {
  const colors = {
    blue: 'bg-blue-50 text-blue-600',
    green: 'bg-green-50 text-green-600',
    purple: 'bg-purple-50 text-purple-600',
    orange: 'bg-orange-50 text-orange-600'
  };
  
  return (
    <div className="bg-white p-5 md:p-6 rounded-2xl border border-gray-200 shadow-sm flex items-center gap-4">
      <div className={`p-3 md:p-4 rounded-xl ${colors[color as keyof typeof colors]}`}>
        <Icon className="w-6 h-6 md:w-7 md:h-7" />
      </div>
      <div>
        <p className="text-sm text-gray-500 font-medium mb-1">{title}</p>
        <p className="text-2xl md:text-3xl font-bold text-gray-900">{count}</p>
      </div>
    </div>
  );
}

