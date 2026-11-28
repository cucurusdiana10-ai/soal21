import React, { useState, useEffect } from 'react';
import {
  KeyRound,
  X,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { User } from '../types';

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User;
}

export default function ChangePasswordModal({ isOpen, onClose, user }: ChangePasswordModalProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    if (isOpen) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrent(false);
      setShowNew(false);
      setShowConfirm(false);
      setError('');
      setSuccessMessage('');
      setLoading(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const verifyCurrentPassword = async (dbPassword: string | null | undefined, username: string, candidate: string): Promise<boolean> => {
    if (dbPassword !== null && dbPassword !== undefined && String(dbPassword).trim() === candidate) {
      return true;
    }

    if (!supabase) return false;

    const emailCandidates = username.includes('@')
      ? [username]
      : [`${username}@sekolah.com`];

    for (const email of emailCandidates) {
      try {
        const { data, error: signInErr } = await supabase.auth.signInWithPassword({
          email,
          password: candidate
        });
        if (!signInErr && data?.user) {
          return true;
        }
      } catch {
        // Continue to next candidate
      }
    }

    return false;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      setError('Layanan database belum tersedia.');
      return;
    }

    setError('');
    setSuccessMessage('');

    const trimmedCurrent = currentPassword.trim();
    const trimmedNew = newPassword.trim();
    const trimmedConfirm = confirmPassword.trim();

    if (!trimmedCurrent) {
      setError('Kata sandi lama wajib diisi.');
      return;
    }
    if (trimmedNew.length < 6) {
      setError('Kata sandi baru minimal harus terdiri dari 6 karakter.');
      return;
    }
    if (/\s/.test(trimmedNew)) {
      setError('Kata sandi baru tidak boleh mengandung spasi.');
      return;
    }
    if (trimmedNew !== trimmedConfirm) {
      setError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }
    if (trimmedNew === trimmedCurrent) {
      setError('Kata sandi baru harus berbeda dari kata sandi lama.');
      return;
    }

    setLoading(true);
    try {
      const { data: dbUser, error: fetchErr } = await supabase
        .from('users')
        .select('id, username, password, status')
        .eq('id', user.id)
        .maybeSingle();

      if (fetchErr || !dbUser) {
        throw new Error('Data akun tidak ditemukan. Silakan muat ulang halaman.');
      }
      if (dbUser.status !== 'active') {
        throw new Error('Akun Anda sedang non-aktif. Hubungi administrator.');
      }

      const isValidCurrent = await verifyCurrentPassword(
        dbUser.password,
        dbUser.username || user.username,
        trimmedCurrent
      );

      if (!isValidCurrent) {
        throw new Error('Kata sandi lama yang Anda masukkan salah.');
      }

      const { error: updateErr } = await supabase
        .from('users')
        .update({ password: trimmedNew })
        .eq('id', user.id);

      if (updateErr) {
        throw new Error(updateErr.message || 'Gagal menyimpan kata sandi baru.');
      }

      try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (sessionData?.session?.user) {
          await supabase.auth.updateUser({ password: trimmedNew });
        }
      } catch {
        // Non-blocking: DB trigger sync_user_to_auth already updates auth.users
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMessage('Kata sandi berhasil diperbarui. Gunakan kata sandi baru saat login berikutnya.');
    } catch (err: any) {
      setError(err?.message || 'Terjadi kesalahan saat mengubah kata sandi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-password-title"
    >
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden border border-gray-200 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-slate-50">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-xs shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="change-password-title" className="text-base font-bold text-gray-900 truncate">
                Ubah Kata Sandi
              </h3>
              <p className="text-xs text-gray-500 truncate">
                {user.name} ({user.username})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-1.5 rounded-xl hover:bg-gray-200/60 transition-colors"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm rounded-xl flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm rounded-xl flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span className="font-medium">{successMessage}</span>
            </div>
          )}

          <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl flex items-start gap-2.5 text-xs text-blue-800">
            <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <span>
              Gunakan minimal 6 karakter tanpa spasi dan jangan bagikan kata sandi Anda kepada orang lain.
            </span>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1.5">
              Kata Sandi Lama
            </label>
            <div className="relative">
              <input
                type={showCurrent ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                disabled={loading}
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none pr-10 transition-all"
                placeholder="Masukkan kata sandi saat ini"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                aria-label="Tampilkan atau sembunyikan kata sandi lama"
              >
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1.5">
              Kata Sandi Baru
            </label>
            <div className="relative">
              <input
                type={showNew ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={loading}
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none pr-10 transition-all"
                placeholder="Minimal 6 karakter"
              />
              <button
                type="button"
                onClick={() => setShowNew((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                aria-label="Tampilkan atau sembunyikan kata sandi baru"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1.5">
              Konfirmasi Kata Sandi Baru
            </label>
            <div className="relative">
              <input
                type={showConfirm ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={loading}
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none pr-10 transition-all"
                placeholder="Ulangi kata sandi baru"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                aria-label="Tampilkan atau sembunyikan konfirmasi kata sandi"
              >
                {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="pt-3 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-100 rounded-xl transition-colors"
            >
              {successMessage ? 'Tutup' : 'Batal'}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl transition-all shadow-sm disabled:opacity-60 flex items-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                <>
                  <KeyRound className="w-4 h-4" />
                  Simpan Sandi Baru
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
