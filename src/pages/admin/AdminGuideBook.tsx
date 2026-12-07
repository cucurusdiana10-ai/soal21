import React, { useState, useMemo } from 'react';
import {
  BookOpen,
  Search,
  Printer,
  ChevronRight,
  ChevronLeft,
  Shield,
  Users,
  GraduationCap,
  Sparkles,
  Activity,
  CheckCircle2,
  X,
  Maximize2,
  Loader2,
  KeyRound,
  FileSpreadsheet,
  Lock
} from 'lucide-react';
import html2pdf from 'html2pdf.js';

import portalLoginImg from '../../assets/images/guide_portal_login_sman21_1796364646894.jpg';
import adminManagementImg from '../../assets/images/guide_admin_management_1796364378102.jpg';
import guruAiStudioImg from '../../assets/images/guide_guru_ai_studio_1796364378871.jpg';
import cbtMonitoringImg from '../../assets/images/guide_cbt_monitoring_1796364379697.jpg';
import siswaLearningImg from '../../assets/images/guide_siswa_learning_1796364379910.jpg';

type RoleCategory = 'all' | 'umum' | 'admin' | 'guru' | 'siswa';

interface GuideSection {
  id: string;
  chapterNumber: string;
  roleCategory: Exclude<RoleCategory, 'all'>;
  roleLabel: string;
  title: string;
  subtitle: string;
  summary: string;
  image: string;
  imageAlt: string;
  imageCaption: string;
  steps: {
    heading: string;
    detail: string;
  }[];
  menuHighlights: {
    menuName: string;
    purpose: string;
    outputOrAction: string;
  }[];
  importantNotes: string[];
}

const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'portal-akses',
    chapterNumber: '01',
    roleCategory: 'umum',
    roleLabel: 'Panduan Umum',
    title: 'Akses Portal, Login Peran & Keamanan Kata Sandi',
    subtitle: 'Gerbang masuk terpadu untuk Administrator, Guru, dan Siswa SMAN 21 Garut',
    summary:
      'Portal Pembelajaran Digital & CBT memisahkan ruang kerja sesuai peran pengguna. Setiap pengguna masuk melalui halaman Login dengan memilih tab peran yang sesuai, lalu dapat mengelola kata sandi akun secara mandiri maupun melalui bantuan Admin.',
    image: portalLoginImg,
    imageAlt: 'Ilustrasi tampilan halaman masuk portal pembelajaran dengan pemilih peran Guru, Siswa, dan Administrator',
    imageCaption: 'Gambar 1.1 — Antarmuka Login terpadu dengan pemilihan tab peran (Guru, Siswa, Administrator).',
    steps: [
      {
        heading: 'Pilih Peran di Halaman Masuk',
        detail:
          'Buka halaman utama aplikasi lalu klik tombol Masuk. Pada formulir login, pilih tab Guru, Siswa, atau Admin sesuai akun Anda.'
      },
      {
        heading: 'Gunakan Identitas Resmi Tanpa Spasi',
        detail:
          'Siswa login menggunakan NISN, Guru menggunakan NIP atau username terdaftar, dan Admin menggunakan kredensial administrator.'
      },
      {
        heading: 'Ubah Sandi Berkala',
        detail:
          'Guru dan Siswa dapat menekan tombol Ubah Sandi pada sidebar kiri (atau ikon kunci di header seluler), memasukkan sandi lama, lalu menetapkan sandi baru minimal 6 karakter tanpa spasi.'
      }
    ],
    menuHighlights: [
      {
        menuName: 'Beranda Portal',
        purpose: 'Menampilkan identitas sekolah, tahun pelajaran, semester aktif, dan ringkasan statistik akun.',
        outputOrAction: 'Akses cepat ke halaman Login atau Dashboard aktif'
      },
      {
        menuName: 'Halaman Login',
        purpose: 'Autentikasi berbasis peran serta notifikasi otomatis bila akun siswa sedang terkunci ujian.',
        outputOrAction: 'Pengalihan langsung ke dashboard peran masing-masing'
      },
      {
        menuName: 'Ubah Sandi Mandiri',
        purpose: 'Memungkinkan Guru dan Siswa memperbarui kata sandi dengan verifikasi sandi lama.',
        outputOrAction: 'Sandi baru langsung aktif di database dan sesi autentikasi'
      }
    ],
    importantNotes: [
      'Jika siswa mengalami 3 kali pelanggaran ujian (keluar tab/aplikasi), login siswa akan dikunci otomatis sampai dibuka oleh Guru Pengawas atau Admin.',
      'Pastikan browser tidak memblokir penyimpanan lokal (localStorage) agar progres ujian tetap aman saat koneksi tidak stabil.'
    ]
  },
  {
    id: 'admin-master-data',
    chapterNumber: '02',
    roleCategory: 'admin',
    roleLabel: 'Panduan Admin',
    title: 'Pengelolaan Data Master, Kelas, Impor & Ekspor Akun',
    subtitle: 'Manajemen terpusat akun Admin, Guru, Kelas, Siswa, serta identitas resmi sekolah',
    summary:
      'Administrator bertugas menyiapkan fondasi operasional sekolah: mendaftarkan rombongan belajar, mengimpor ratusan akun guru dan siswa dari Excel dalam hitungan detik, mengunduh daftar akun siswa per kelas ke Excel atau PDF, serta mengatur kop surat sekolah.',
    image: adminManagementImg,
    imageAlt: 'Ilustrasi konsol Administrator menampilkan tabel data siswa dan guru, tombol impor Excel, ekspor PDF, dan pengaturan sekolah',
    imageCaption: 'Gambar 2.1 — Ruang kerja Administrator untuk mengelola data pengguna, kelas, ekspor PDF/Excel, dan pengaturan aplikasi.',
    steps: [
      {
        heading: 'Buat Daftar Kelas Terlebih Dahulu',
        detail:
          'Masuk ke menu Kelola Kelas untuk menambahkan nama rombongan belajar (misal X-A, XI-IPA 1) dan menugaskan Wali Kelas dari daftar guru.'
      },
      {
        heading: 'Impor Guru & Siswa via Template Excel',
        detail:
          'Pada menu Kelola Guru atau Data Siswa, klik Template Excel agar format kolom dan daftar kelas terdaftar sesuai. Unggah kembali file .xlsx untuk menyimpan seluruh akun sekaligus.'
      },
      {
        heading: 'Unduh Daftar Akun Siswa Per Kelas (Excel & PDF)',
        detail:
          'Di menu Data Siswa, gunakan tombol Unduh Excel atau Unduh PDF untuk menghasilkan dokumen rapi yang sudah diurutkan per kelas beserta Username (NISN), Password, dan Status aktif.'
      },
      {
        heading: 'Atur Identitas & Pengesahan Sekolah',
        detail:
          'Buka menu Kelola Aplikasi untuk mengisi nama sekolah, NPSN, tahun pelajaran, semester, nama Kepala Sekolah, NIP, tanda tangan digital, serta stempel sekolah untuk keperluan cetak dokumen.'
      }
    ],
    menuHighlights: [
      {
        menuName: 'Kelola Admin & Kelola Guru',
        purpose: 'Menambah, mengubah status aktif/non-aktif, mengatur mapel ampu, dan mengubah sandi akun.',
        outputOrAction: 'Sinkronisasi akun guru dan daftar mata pelajaran'
      },
      {
        menuName: 'Kelola Kelas',
        purpose: 'Mengatur daftar kelas, wali kelas, serta memeriksa daftar siswa anggota setiap rombel.',
        outputOrAction: 'Pemetaan rombel untuk bahan ajar dan ujian'
      },
      {
        menuName: 'Data Siswa',
        purpose: 'Filter per kelas, impor massal Excel, ubah sandi cepat, serta ekspor Excel/PDF urut per kelas.',
        outputOrAction: 'File .xlsx (2 sheet) & .pdf berkop sekolah siap cetak'
      },
      {
        menuName: 'Kelola Aplikasi',
        purpose: 'Konfigurasi metadata sekolah, semester aktif, dan aset tanda tangan Kepala Sekolah.',
        outputOrAction: 'Header dan pengesahan otomatis pada Modul Ajar & PDF'
      }
    ],
    importantNotes: [
      'Penamaan kolom KELAS pada file Excel impor sebaiknya persis dengan nama di sheet DAFTAR_KELAS agar siswa otomatis masuk ke rombel yang tepat.',
      'Fitur Unduh Excel Data Siswa otomatis membuat dua sheet: DATA_SISWA_PER_KELAS dan REKAP_PER_KELAS.'
    ]
  },
  {
    id: 'guru-perangkat-ajar',
    chapterNumber: '03',
    roleCategory: 'guru',
    roleLabel: 'Panduan Guru',
    title: 'Perangkat Ajar AI: CP, Modul Ajar, LKPD & Bahan Ajar Multi-Format',
    subtitle: 'Alur penyusunan perangkat pembelajaran Kurikulum Merdeka berbasis Kecerdasan Artifisial',
    summary:
      'Guru dapat merancang seluruh perangkat ajar secara berurutan dari Capaian Pembelajaran (CP) resmi hingga Modul Ajar, Lembar Kerja Peserta Didik (LKPD), dan Bahan Ajar interaktif dalam 10 format media lengkap dengan latihan soal.',
    image: guruAiStudioImg,
    imageAlt: 'Ilustrasi studio perangkat ajar AI guru menampilkan Modul Ajar, slide interaktif, peta konsep, dan kartu LKPD',
    imageCaption: 'Gambar 3.1 — Studio Perangkat Ajar AI Guru: integrasi Modul Ajar, Bahan Ajar multi-format, dan LKPD.',
    steps: [
      {
        heading: '1. Telusuri Capaian Pembelajaran (Lihat CP)',
        detail:
          'Buka menu Lihat CP untuk mencari CP sesuai mata pelajaran dan fase (Fase E / Fase F), lalu salin atau gunakan langsung sebagai dasar pembuatan modul.'
      },
      {
        heading: '2. Susun Modul Ajar Otomatis',
        detail:
          'Di menu Modul Ajar Otomatis, pilih mapel, kelas, metode pembelajaran, jumlah pertemuan, dan alokasi waktu. Hasil modul bisa disunting, diekspor ke PDF maupun Word (.docx), termasuk unduhan khusus Latihan Soal Word.'
      },
      {
        heading: '3. Buat LKPD & Bahan Ajar Multi-Format',
        detail:
          'Gunakan menu Lembar Kerja (LKPD) untuk membuat lembar aktivitas terstruktur, lalu buka Bahan Ajar AI untuk menganalisis Modul Ajar dan meracik materi ke format Slide Interaktif, Video Pembelajaran, Gamifikasi, Peta Konsep, Infografis, Modul Digital, Simulasi, Web, Podcast Audio, atau Format Bebas.'
      },
      {
        heading: '4. Kirim ke Multi-Kelas & Unduh Latihan Soal Word',
        detail:
          'Guru dapat menargetkan lebih dari satu kelas sekaligus saat menyimpan Bahan Ajar, mengatur jumlah soal serta opsi Pilihan Ganda A–E, menggunakan Asisten Kreatif AI, dan mengunduh latihan soal ke format Word (.docx).'
      }
    ],
    menuHighlights: [
      {
        menuName: 'Lihat CP',
        purpose: 'Gudang referensi Capaian Pembelajaran Kurikulum Merdeka lintas mapel dan fase.',
        outputOrAction: 'Salin teks CP atau teruskan langsung ke generator Modul Ajar'
      },
      {
        menuName: 'Modul Ajar Otomatis',
        purpose: 'Menyusun RPP/Modul Ajar lengkap dari identitas hingga asesmen dan pengayaan.',
        outputOrAction: 'Editor modul, Ekspor PDF, Word (.docx), & Soal Word'
      },
      {
        menuName: 'Lembar Kerja (LKPD)',
        purpose: 'Menghasilkan lembar aktivitas siswa selaras dengan pertemuan Modul Ajar.',
        outputOrAction: 'Dokumen LKPD siap cetak dan simpan arsip'
      },
      {
        menuName: 'Bahan Ajar AI',
        purpose: 'Mengubah Modul Ajar menjadi 10 format media interaktif plus Asisten Kreatif AI.',
        outputOrAction: 'Publikasi langsung ke akun siswa di multi-kelas & unduh soal Word'
      }
    ],
    importantNotes: [
      'Gunakan fitur Asisten Kreatif AI pada Bahan Ajar untuk menyederhanakan bahasa materi, membuat analogi kontekstual, atau menambah aktivitas kolaboratif sesuai tingkat kelas.',
      'Pastikan pratinjau Bahan Ajar sudah diperiksa sebelum dikirim agar siswa langsung menerima tampilan interaktif terbaik.'
    ]
  },
  {
    id: 'cbt-soal-monitoring',
    chapterNumber: '04',
    roleCategory: 'guru',
    roleLabel: 'Panduan Guru & Admin',
    title: 'Bank Soal CBT, Monitoring Ujian & Reset Siswa Terkunci',
    subtitle: 'Pembuatan soal berjenjang, pengawasan ujian real-time, koreksi esai AI, dan buka kunci lintas guru',
    summary:
      'Sistem evaluasi mendukung pembuatan soal manual maupun AI dengan tingkat kesukaran terukur (Mudah, Sedang, Sukar) dan bobot poin khusus. Selama ujian berlangsung, Guru dan Admin dapat memantau progres siswa secara langsung serta membuka kunci siswa yang terkendala.',
    image: cbtMonitoringImg,
    imageAlt: 'Ilustrasi dashboard monitoring ujian online menampilkan status aktif siswa, peringatan pelanggaran terkunci, tombol reset buka kunci, dan grafik kesulitan soal',
    imageCaption: 'Gambar 4.1 — Konsol Monitoring Ujian real-time, distribusi tingkat kesulitan soal, dan aksi Reset Buka Kunci.',
    steps: [
      {
        heading: 'Buat Paket Soal & Atur Bobot Kesulitan',
        detail:
          'Di menu Buat Soal, pilih kelas tujuan, jenis soal (Pilihan Ganda A–E, Esai, atau Campuran), tentukan jumlah butir Mudah/Sedang/Sukar beserta poinnya, atur KKM dan batas durasi pengerjaan.'
      },
      {
        heading: 'Bagikan Token & Pantau di Monitoring Ujian Guru',
        detail:
          'Guru membuka Monitoring Ujian untuk melihat token dinamis ujian, status siswa (Online, Kendala Jaringan, Terkunci, Selesai), dan mengekspor laporan nilai Excel setelah ujian berakhir.'
      },
      {
        heading: 'Reset Login Tanpa Menghapus Jawaban',
        detail:
          'Jika siswa terputus jaringan atau terkunci karena 3x pelanggaran, Guru dapat menekan Reset Login pada ujiannya, atau Admin membuka menu Monitoring Ujian di akun Admin untuk mereset siswa terkunci lintas guru secara satuan maupun massal.'
      },
      {
        heading: 'Koreksi Nilai & Unduh Laporan Excel',
        detail:
          'Masuk ke menu Laporan Nilai untuk memeriksa skor otomatis Pilihan Ganda, menilai jawaban Esai (manual atau dengan rekomendasi skor AI), dan mengunduh rekap nilai kelas.'
      }
    ],
    menuHighlights: [
      {
        menuName: 'Buat Soal (Guru)',
        purpose: 'Generator soal AI & manual dengan kontrol tingkat kesulitan, poin, KKM, dan status aktif.',
        outputOrAction: 'Paket ujian CBT terbit langsung ke Tugas Siswa'
      },
      {
        menuName: 'Monitoring Ujian (Guru)',
        purpose: 'Token ujian, pantau progres real-time, log pelanggaran, Reset Login, dan Selesaikan Ujian paksa.',
        outputOrAction: 'Kontrol penuh sesi ujian kelas ampu'
      },
      {
        menuName: 'Monitoring Ujian (Admin)',
        purpose: 'Rekap siswa terkunci lintas seluruh guru dan pemantauan per paket ujian.',
        outputOrAction: 'Reset & Buka Kunci satuan/massal tanpa hapus jawaban'
      },
      {
        menuName: 'Laporan Nilai (Guru)',
        purpose: 'Rekap nilai kelas, koreksi jawaban esai siswa, dan ekspor laporan.',
        outputOrAction: 'Daftar nilai tervalidasi dan file Excel nilai'
      }
    ],
    importantNotes: [
      'Aksi Reset Login oleh Guru maupun Admin TIDAK menghapus jawaban yang sudah dikerjakan siswa dan otomatis mengembalikan hitungan pelanggaran menjadi 0.',
      'Fitur Selesaikan Ujian hanya digunakan apabila siswa sudah selesai mengerjakan tetapi lupa menekan tombol kumpulkan.'
    ]
  },
  {
    id: 'ruang-belajar-siswa',
    chapterNumber: '05',
    roleCategory: 'siswa',
    roleLabel: 'Panduan Siswa',
    title: 'Ruang Belajar Siswa: Tugas Ujian, Materi Interaktif & Daftar Nilai',
    subtitle: 'Pengalaman belajar ramah perangkat mobile dengan penyimpanan jawaban otomatis',
    summary:
      'Siswa memiliki tiga menu utama yang ringkas di desktop maupun navigasi bawah ponsel: Tugas Saya untuk mengerjakan ujian CBT dengan Mode Fokus ringan, Materi Saya untuk mempelajari bahan ajar interaktif dari guru, dan Daftar Nilai untuk memantau hasil belajar.',
    image: siswaLearningImg,
    imageAlt: 'Ilustrasi antarmuka ruang belajar siswa menampilkan materi interaktif, soal mode fokus pilihan ganda A hingga E, dan ringkasan nilai',
    imageCaption: 'Gambar 5.1 — Tampilan ruang belajar siswa: Materi Interaktif, Mode Fokus Ujian, dan Ringkasan Nilai.',
    steps: [
      {
        heading: 'Akses Materi Pembelajaran di Materi Saya',
        detail:
          'Siswa memilih mata pelajaran dan topik bahan ajar yang telah dibagikan guru untuk membaca modul, melihat peta konsep, menonton video pembelajaran, dan mengerjakan kuis latihan.'
      },
      {
        heading: 'Kerjakan Ujian di Menu Tugas Saya',
        detail:
          'Pilih ujian yang aktif, masukkan Token dari guru pengawas, lalu kerjakan soal dalam Mode Fokus (satu soal per layar agar hemat memori di ponsel) atau tampilan daftar penuh.'
      },
      {
        heading: 'Patuhi Aturan Anti-Kecurangan',
        detail:
          'Jangan berpindah tab, membuka aplikasi lain, atau keluar dari layar ujian. Jika melanggar 3 kali, sesi akan dikunci otomatis sementara jawaban tetap tersimpan aman.'
      },
      {
        heading: 'Periksa Nilai & Umpan Balik',
        detail:
          'Setelah ujian dikumpulkan dan dinilai, siswa dapat membuka menu Daftar Nilai untuk melihat perolehan skor akhir serta catatan umpan balik dari guru.'
      }
    ],
    menuHighlights: [
      {
        menuName: 'Tugas Saya',
        purpose: 'Daftar ujian aktif, verifikasi token, mode fokus pengerjaan soal, dan auto-save jawaban.',
        outputOrAction: 'Pengiriman jawaban aman ke server & penyimpanan lokal'
      },
      {
        menuName: 'Materi Saya',
        purpose: 'Penampil bahan ajar interaktif multi-format (slide, mind map, video, simulasi, kuis).',
        outputOrAction: 'Pembelajaran mandiri dan latihan pemahaman materi'
      },
      {
        menuName: 'Daftar Nilai',
        purpose: 'Riwayat hasil ujian yang telah dikerjakan lengkap dengan skor dan catatan guru.',
        outputOrAction: 'Transparansi capaian belajar siswa'
      }
    ],
    importantNotes: [
      'Jawaban siswa disimpan otomatis setiap kali memilih opsi sehingga tidak hilang jika sinyal melemah sesaat.',
      'Pada perangkat ponsel, navigasi bawah memudahkan siswa berpindah antara Tugas Saya, Materi Saya, dan Daftar Nilai.'
    ]
  }
];

const ROLE_TABS: { id: RoleCategory; label: string }[] = [
  { id: 'all', label: 'Semua Bab' },
  { id: 'umum', label: 'Umum & Login' },
  { id: 'admin', label: 'Administrator' },
  { id: 'guru', label: 'Guru' },
  { id: 'siswa', label: 'Siswa' }
];

function GuideVisualFrame({
  src,
  alt,
  caption,
  chapterNumber,
  title,
  onZoom
}: {
  src: string;
  alt: string;
  caption: string;
  chapterNumber: string;
  title: string;
  onZoom: () => void;
}) {
  const [imgError, setImgError] = useState(false);

  return (
    <figure className="space-y-2.5">
      <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
        {imgError ? (
          <div className="aspect-video w-full flex flex-col items-center justify-center p-6 text-center bg-slate-100 text-slate-600">
            <BookOpen className="w-10 h-10 text-blue-700 mb-2" />
            <p className="text-sm font-semibold text-slate-800">
              Bab {chapterNumber} · {title}
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md">{caption}</p>
          </div>
        ) : (
          <>
            <img
              src={src}
              alt={alt}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full aspect-video object-cover block"
            />
            <button
              type="button"
              onClick={onZoom}
              className="absolute bottom-3 right-3 px-3 py-1.5 bg-slate-900/85 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title="Perbesar gambar"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Perbesar
            </button>
          </>
        )}
      </div>
      <figcaption className="text-xs text-slate-500 leading-relaxed">{caption}</figcaption>
    </figure>
  );
}

export default function AdminGuideBook() {
  const [roleFilter, setRoleFilter] = useState<RoleCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState<string>(GUIDE_SECTIONS[0].id);
  const [lightboxItem, setLightboxItem] = useState<{ src: string; alt: string; caption: string } | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GUIDE_SECTIONS.filter((sec) => {
      if (roleFilter !== 'all' && sec.roleCategory !== roleFilter) return false;
      if (!q) return true;
      const inSteps = sec.steps.some(
        (s) => s.heading.toLowerCase().includes(q) || s.detail.toLowerCase().includes(q)
      );
      const inMenus = sec.menuHighlights.some(
        (m) => m.menuName.toLowerCase().includes(q) || m.purpose.toLowerCase().includes(q)
      );
      return (
        sec.title.toLowerCase().includes(q) ||
        sec.subtitle.toLowerCase().includes(q) ||
        sec.summary.toLowerCase().includes(q) ||
        sec.roleLabel.toLowerCase().includes(q) ||
        inSteps ||
        inMenus
      );
    });
  }, [roleFilter, searchQuery]);

  const activeSection = useMemo(() => {
    if (filteredSections.length === 0) return null;
    return filteredSections.find((s) => s.id === selectedSectionId) || filteredSections[0];
  }, [filteredSections, selectedSectionId]);

  const activeIndex = activeSection
    ? filteredSections.findIndex((s) => s.id === activeSection.id)
    : -1;

  const handleDownloadPdfGuide = async () => {
    setExportingPdf(true);
    try {
      const escapeHtml = (str: string) =>
        str
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');

      const container = document.createElement('div');
      container.style.width = '100%';
      container.style.backgroundColor = '#ffffff';
      container.style.color = '#0f172a';
      container.style.fontFamily = 'Arial, Helvetica, sans-serif';
      container.style.fontSize = '11px';
      container.style.lineHeight = '1.5';
      container.style.padding = '8px';

      const sectionsHtml = GUIDE_SECTIONS.map((sec) => {
        const stepsHtml = sec.steps
          .map(
            (st, idx) => `
            <div style="margin-bottom: 8px;">
              <div style="font-weight: 700; color: #0f172a;">${idx + 1}. ${escapeHtml(st.heading)}</div>
              <div style="color: #334155; margin-top: 2px;">${escapeHtml(st.detail)}</div>
            </div>
          `
          )
          .join('');

        const menusHtml = sec.menuHighlights
          .map(
            (m) => `
            <tr>
              <td style="border: 1px solid #cbd5e1; padding: 6px 8px; font-weight: 700; color: #1e3a8a;">${escapeHtml(m.menuName)}</td>
              <td style="border: 1px solid #cbd5e1; padding: 6px 8px; color: #334155;">${escapeHtml(m.purpose)}</td>
              <td style="border: 1px solid #cbd5e1; padding: 6px 8px; color: #0f172a;">${escapeHtml(m.outputOrAction)}</td>
            </tr>
          `
          )
          .join('');

        const notesHtml = sec.importantNotes
          .map((n) => `<li style="margin-bottom: 4px; color: #334155;">${escapeHtml(n)}</li>`)
          .join('');

        return `
          <div style="margin-bottom: 24px; page-break-inside: avoid;">
            <div style="font-size: 10px; font-weight: 700; color: #1d4ed8; margin-bottom: 3px;">
              Bab ${escapeHtml(sec.chapterNumber)} &middot; ${escapeHtml(sec.roleLabel)}
            </div>
            <h2 style="font-size: 15px; font-weight: 800; color: #0f172a; margin: 0 0 4px 0;">
              ${escapeHtml(sec.title)}
            </h2>
            <p style="font-size: 11px; color: #475569; margin: 0 0 10px 0;">
              ${escapeHtml(sec.summary)}
            </p>
            <div style="margin-bottom: 10px; border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden;">
              <img src="${sec.image}" style="width: 100%; max-height: 210px; object-fit: cover; display: block;" />
              <div style="background-color: #f8fafc; padding: 5px 8px; font-size: 9.5px; color: #475569; border-top: 1px solid #e2e8f0;">
                ${escapeHtml(sec.imageCaption)}
              </div>
            </div>
            <div style="margin-bottom: 10px;">
              <div style="font-size: 11.5px; font-weight: 700; color: #0f172a; margin-bottom: 6px;">Langkah Penggunaan</div>
              ${stepsHtml}
            </div>
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 10px;">
              <thead>
                <tr style="background-color: #1e293b; color: #ffffff;">
                  <th style="border: 1px solid #1e293b; padding: 6px 8px; text-align: left; width: 25%;">Menu</th>
                  <th style="border: 1px solid #1e293b; padding: 6px 8px; text-align: left; width: 45%;">Fungsi Utama</th>
                  <th style="border: 1px solid #1e293b; padding: 6px 8px; text-align: left; width: 30%;">Hasil / Aksi</th>
                </tr>
              </thead>
              <tbody>${menusHtml}</tbody>
            </table>
            <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 12px;">
              <div style="font-size: 10.5px; font-weight: 700; color: #0f172a; margin-bottom: 4px;">Catatan Penting</div>
              <ul style="margin: 0; padding-left: 16px;">${notesHtml}</ul>
            </div>
          </div>
        `;
      }).join('');

      container.innerHTML = `
        <div style="border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 18px; text-align: center;">
          <div style="font-size: 16px; font-weight: 800; color: #0f172a;">
            BUKU PANDUAN PENGGUNAAN APLIKASI
          </div>
          <div style="font-size: 12px; font-weight: 700; color: #1d4ed8; margin-top: 2px;">
            Portal Pembelajaran Digital &amp; CBT SMAN 21 Garut
          </div>
          <div style="font-size: 10px; color: #475569; margin-top: 4px;">
            Panduan Lengkap Administrator, Guru, dan Siswa &middot; Dicetak ${new Date().toLocaleDateString('id-ID', {
              day: 'numeric',
              month: 'long',
              year: 'numeric'
            })}
          </div>
        </div>
        ${sectionsHtml}
      `;

      const pdfOptions = {
        margin: [10, 10, 12, 10] as [number, number, number, number],
        filename: `Buku_Panduan_Aplikasi_SMAN21Garut_${new Date().toISOString().slice(0, 10)}.pdf`,
        image: { type: 'jpeg' as const, quality: 0.95 },
        html2canvas: { scale: 2, useCORS: true, logging: false, backgroundColor: '#ffffff' },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' as const },
        pagebreak: { mode: ['css', 'legacy'] }
      };

      await html2pdf().set(pdfOptions).from(container).save();
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Top Bar / Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium mb-1">
            <span>Administrator</span>
            <span aria-hidden="true">/</span>
            <span>Buku Panduan Aplikasi</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Buku Panduan Lengkap Aplikasi
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Dokumentasi operasional seluruh modul Portal Pembelajaran Digital &amp; CBT untuk Admin, Guru, dan Siswa lengkap dengan ilustrasi antarmuka.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadPdfGuide}
          disabled={exportingPdf}
          className="px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {exportingPdf ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Menyiapkan PDF...
            </>
          ) : (
            <>
              <Printer className="w-4 h-4" />
              Unduh Buku Panduan (PDF)
            </>
          )}
        </button>
      </div>

      {/* Role Summary Overview Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-start gap-3">
          <div className="p-2.5 bg-slate-100 text-slate-700 rounded-lg shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Bab 01 · Umum</p>
            <p className="text-sm font-semibold text-slate-900 mt-0.5">Login &amp; Ubah Sandi</p>
            <p className="text-xs text-slate-500 mt-1">Autentikasi 3 peran dan keamanan akun mandiri.</p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-start gap-3">
          <div className="p-2.5 bg-blue-50 text-blue-700 rounded-lg shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Bab 02 · Administrator</p>
            <p className="text-sm font-semibold text-slate-900 mt-0.5">Master Data &amp; Ekspor</p>
            <p className="text-xs text-slate-500 mt-1">Kelola kelas, impor Excel, unduh PDF/Excel siswa.</p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-start gap-3">
          <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-lg shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Bab 03–04 · Guru &amp; CBT</p>
            <p className="text-sm font-semibold text-slate-900 mt-0.5">Perangkat Ajar &amp; Ujian</p>
            <p className="text-xs text-slate-500 mt-1">CP, Modul Ajar, LKPD, 10 format Bahan Ajar, &amp; Monitoring.</p>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 flex items-start gap-3">
          <div className="p-2.5 bg-indigo-50 text-indigo-700 rounded-lg shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Bab 05 · Siswa</p>
            <p className="text-sm font-semibold text-slate-900 mt-0.5">Materi &amp; Mode Fokus CBT</p>
            <p className="text-xs text-slate-500 mt-1">Akses materi interaktif, kerjakan tugas, dan lihat nilai.</p>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {ROLE_TABS.map((tab) => {
            const isActive = roleFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoleFilter(tab.id)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari panduan fitur, menu, atau langkah..."
            className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-600 focus:border-blue-600 outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              aria-label="Hapus pencarian"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Book Workspace: Table of Contents + Active Chapter */}
      {!activeSection ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <BookOpen className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          <p className="text-base font-semibold text-slate-900">Materi panduan tidak ditemukan</p>
          <p className="text-sm text-slate-500 mt-1">
            Tidak ada bab yang cocok dengan kata kunci &ldquo;{searchQuery}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setRoleFilter('all');
            }}
            className="mt-4 px-4 py-2 bg-blue-700 text-white text-xs font-semibold rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
          >
            Tampilkan Semua Bab
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Daftar Isi (Table of Contents) */}
          <aside className="lg:col-span-4 bg-white rounded-xl border border-slate-200 overflow-hidden lg:sticky lg:top-6">
            <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">Daftar Isi Panduan</span>
              <span className="text-xs text-slate-500 tabular-nums">
                {filteredSections.length} Bab
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {filteredSections.map((sec) => {
                const isSelected = activeSection.id === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setSelectedSectionId(sec.id)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                        <span className="font-mono tabular-nums font-semibold text-blue-700">
                          Bab {sec.chapterNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{sec.roleLabel}</span>
                      </div>
                      <p
                        className={`text-sm font-semibold leading-snug ${
                          isSelected ? 'text-blue-900' : 'text-slate-900'
                        }`}
                      >
                        {sec.title}
                      </p>
                    </div>
                    <ChevronRight
                      className={`w-4 h-4 shrink-0 mt-1 ${
                        isSelected ? 'text-blue-700' : 'text-slate-400'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Quick Troubleshooting Legend */}
            <div className="p-4 border-t border-slate-200 bg-slate-50 space-y-2.5">
              <p className="text-xs font-bold text-slate-800">Rujukan Cepat Keamanan Akun</p>
              <div className="flex items-start gap-2 text-xs text-slate-600">
                <Lock className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                <span>Siswa terkunci (3x pelanggaran) dibuka dari menu Monitoring Ujian Admin atau Guru.</span>
              </div>
              <div className="flex items-start gap-2 text-xs text-slate-600">
                <KeyRound className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                <span>Lupa sandi siswa/guru dapat langsung direset Admin pada kolom Aksi tabel pengguna.</span>
              </div>
            </div>
          </aside>

          {/* Right Column: Active Chapter Content */}
          <article className="lg:col-span-8 bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-8">
            {/* Chapter Header */}
            <header className="space-y-2 pb-6 border-b border-slate-200">
              <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                <span className="font-mono tabular-nums text-blue-700 font-semibold">
                  Bab {activeSection.chapterNumber}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeSection.roleLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{activeSection.steps.length} Langkah Utama</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 leading-snug">
                {activeSection.title}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">{activeSection.summary}</p>
            </header>

            {/* Chapter Application Illustration */}
            <GuideVisualFrame
              src={activeSection.image}
              alt={activeSection.imageAlt}
              caption={activeSection.imageCaption}
              chapterNumber={activeSection.chapterNumber}
              title={activeSection.title}
              onZoom={() =>
                setLightboxItem({
                  src: activeSection.image,
                  alt: activeSection.imageAlt,
                  caption: activeSection.imageCaption
                })
              }
            />

            {/* Step-by-Step Operational Guide */}
            <section className="space-y-4">
              <h3 className="text-base font-bold text-slate-900">Langkah Operasional Penggunaan</h3>
              <ol className="space-y-4">
                {activeSection.steps.map((step, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-4 pb-4 border-b border-slate-100 last:border-b-0 last:pb-0"
                  >
                    <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-800 font-mono tabular-nums text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="space-y-1">
                      <h4 className="text-sm font-semibold text-slate-900">{step.heading}</h4>
                      <p className="text-sm text-slate-600 leading-relaxed">{step.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            {/* Menu Reference Table */}
            <section className="space-y-3">
              <h3 className="text-base font-bold text-slate-900">Ringkasan Menu &amp; Fungsi</h3>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3 whitespace-nowrap">Nama Menu</th>
                      <th className="px-4 py-3">Fungsi Utama</th>
                      <th className="px-4 py-3">Hasil / Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeSection.menuHighlights.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap align-top">
                          {item.menuName}
                        </td>
                        <td className="px-4 py-3 text-slate-600 align-top leading-relaxed">
                          {item.purpose}
                        </td>
                        <td className="px-4 py-3 text-slate-800 font-medium align-top leading-relaxed">
                          {item.outputOrAction}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Important Notes */}
            <section className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900">Catatan Penting Operasional</h3>
              <ul className="space-y-2">
                {activeSection.importantNotes.map((note, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700 leading-relaxed">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Chapter Prev / Next Navigation */}
            <footer className="pt-6 border-t border-slate-200 flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={activeIndex <= 0}
                onClick={() => {
                  if (activeIndex > 0) setSelectedSectionId(filteredSections[activeIndex - 1].id);
                }}
                className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                Bab Sebelumnya
              </button>

              <span className="text-xs text-slate-500 tabular-nums hidden sm:inline">
                Bab {activeIndex + 1} dari {filteredSections.length}
              </span>

              <button
                type="button"
                disabled={activeIndex === -1 || activeIndex >= filteredSections.length - 1}
                onClick={() => {
                  if (activeIndex >= 0 && activeIndex < filteredSections.length - 1) {
                    setSelectedSectionId(filteredSections[activeIndex + 1].id);
                  }
                }}
                className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-40 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                Bab Berikutnya
                <ChevronRight className="w-4 h-4" />
              </button>
            </footer>
          </article>
        </div>
      )}

      {/* Visual Gallery Strip of All Application Previews */}
      <section className="pt-4 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Galeri Ilustrasi Tampilan Aplikasi</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Klik gambar mana saja untuk melihat pratinjau ukuran penuh atau langsung membuka bab panduan terkait.
            </p>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">{GUIDE_SECTIONS.length} Gambar</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {GUIDE_SECTIONS.map((sec) => (
            <div
              key={sec.id}
              className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col"
            >
              <button
                type="button"
                onClick={() =>
                  setLightboxItem({
                    src: sec.image,
                    alt: sec.imageAlt,
                    caption: sec.imageCaption
                  })
                }
                className="block w-full aspect-video bg-slate-100 overflow-hidden cursor-pointer focus:outline-none"
                title={`Perbesar ${sec.title}`}
              >
                <img
                  src={sec.image}
                  alt={sec.imageAlt}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover hover:scale-105 transition-transform duration-200"
                />
              </button>
              <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                <div>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Bab {sec.chapterNumber} · {sec.roleLabel}
                  </p>
                  <p className="text-xs font-semibold text-slate-900 line-clamp-2 mt-0.5">
                    {sec.title}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRoleFilter('all');
                    setSearchQuery('');
                    setSelectedSectionId(sec.id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="text-xs font-semibold text-blue-700 hover:text-blue-900 text-left flex items-center gap-1 cursor-pointer"
                >
                  Baca Bab
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Image Zoom Lightbox Modal */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          onClick={() => setLightboxItem(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-white rounded-2xl max-w-5xl w-full overflow-hidden shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <p className="text-xs sm:text-sm font-semibold text-slate-800 truncate pr-4">
                {lightboxItem.caption}
              </p>
              <button
                type="button"
                onClick={() => setLightboxItem(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg transition-colors shrink-0 cursor-pointer"
                aria-label="Tutup pratinjau gambar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-slate-100 p-2 sm:p-4 flex items-center justify-center max-h-[80vh]">
              <img
                src={lightboxItem.src}
                alt={lightboxItem.alt}
                referrerPolicy="no-referrer"
                className="max-h-[72vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
