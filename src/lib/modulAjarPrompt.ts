export interface ModulAjarPromptInput {
  subject: string;
  cp: string;
  grade?: string;
  metode?: string;
  pertemuanMetode?: string[];
  pertemuanCount?: number;
  alokasiWaktu?: string;
  tanggalCetak?: string;
  namaGuru?: string;
  nipGuru?: string;
  namaSekolah?: string;
  npsn?: string;
  alamatSekolah?: string;
  tahunPelajaran?: string;
  semester?: string;
  namaKepsek?: string;
  nipKepsek?: string;
  customTujuanPembelajaran?: string;
}

export function buildModulAjarPrompt(input: ModulAjarPromptInput): string {
  const schoolName = input.namaSekolah || 'SMAN 21 Garut';
  const schoolNpsn = input.npsn || '20209194';
  const schoolAddress = input.alamatSekolah || 'Jl. Raya Talegong No. 21, Kec. Talegong, Kab. Garut, Jawa Barat 44167';
  const teacherName = input.namaGuru || 'Guru Pengampu';
  const teacherNip = input.nipGuru || '-';
  const totalMeetings = Math.max(1, Number(input.pertemuanCount) || 2);
  const timeAllocation = input.alokasiWaktu || '2 x 45 Menit (2 JP)';
  const methodChosen = input.metode || 'Problem-Based Learning (PBL)';
  const targetGrade = input.grade || 'Fase E (Kelas X)';
  const academicYear = input.tahunPelajaran || '2026/2027';
  const currentSemester = input.semester || 'Ganjil';
  const headmaster = input.namaKepsek || 'Agus Supriatna, S.Pd., M.Si.';
  const headmasterNip = input.nipKepsek || '';
  const customTp = input.customTujuanPembelajaran?.trim() || '';

  const meetingMethods: string[] =
    Array.isArray(input.pertemuanMetode) && input.pertemuanMetode.length > 0
      ? input.pertemuanMetode.slice(0, totalMeetings)
      : Array(totalMeetings).fill(methodChosen);

  while (meetingMethods.length < totalMeetings) {
    meetingMethods.push(methodChosen);
  }

  const meetingMethodsDesc = meetingMethods.map((m, idx) => `Pertemuan ${idx + 1}: ${m}`).join('; ');
  const is5JP =
    timeAllocation.includes('5 JP') ||
    timeAllocation.includes('5 jp') ||
    timeAllocation.includes('5 x 45');

  return `Anda adalah pakar Kurikulum Merdeka & Pembelajaran Mendalam (Deep Learning) jenjang SMA di ${schoolName}.
Rancang MODUL AJAR PEMBELAJARAN MENDALAM yang operasional, berbobot, dan siap pakai dalam format JSON MURNI (tanpa markdown/teks pengantar).

DATA MASUKAN:
- Sekolah: ${schoolName} (NPSN: ${schoolNpsn}), Alamat: ${schoolAddress}
- Guru: ${teacherName} (NIP/ID: ${teacherNip}) | Kepala Sekolah: ${headmaster}${headmasterNip ? ` (NIP. ${headmasterNip})` : ''}
- Tahun/Semester: ${academicYear} / ${currentSemester}
- Mapel: ${input.subject} | Fase/Kelas: ${targetGrade}
- CP: ${JSON.stringify(input.cp)}
${customTp ? `- TP DITENTUKAN GURU (WAJIB DIPAKAI APA ADANYA untuk tujuanPembelajaran): ${JSON.stringify(customTp)}` : ''}
- Jumlah Pertemuan: TEPAT ${totalMeetings} item pada array "pertemuan"
- Alokasi Waktu: ${is5JP ? '5 JP (Pertemuan 1: 2 JP = 90 Menit [Pendahuluan 15, Inti 60, Penutup 15]; Pertemuan 2: 3 JP = 135 Menit [Pendahuluan 15, Inti 105, Penutup 15]; distribusikan jika >2 pertemuan)' : timeAllocation}
- Metode Per Pertemuan: ${meetingMethods.map((m, i) => `P${i + 1}=${m}`).join(', ')}
${input.tanggalCetak ? `- Tanggal Cetak: ${input.tanggalCetak}` : ''}

ATURAN WAJIB:
1. KKTP ("kriteriaKetercapaianTujuanPembelajaran"): Setiap butir pada "tujuanPembelajaran" wajib memiliki 1 objek KKTP dengan aspek spesifik TP tersebut dan 4 rentang skor: "sangatMahir" (86-100), "mahir" (71-85), "berkembang" (56-70), "perluBimbingan" (<56).
2. "dimensiProfilLulusan": Gunakan tepat 8 Dimensi Lulusan (jangan tulis Profil Pelajar Pancasila): (1) Keimanan & Ketakwaan terhadap Tuhan YME, (2) Kewargaan, (3) Penalaran Kritis, (4) Kreativitas, (5) Kolaborasi, (6) Kemandirian, (7) Kesehatan, (8) Komunikasi — masing-masing kontekstual terhadap materi. Jangan sertakan atribut "targetPesertaDidik".
3. Setiap item di "pertemuan" (total ${totalMeetings} item) harus memuat:
   - "kegiatanPendahuluan" (durasi "15 Menit", 6-7 langkah operasional: Orientasi & doa, Presensi & kesiapan ruang, Mindfulness/STOP/ice breaking, Apersepsi kontekstual materi, Pertanyaan pemantik & manfaat nyata, Penyampaian TP & asesmen, Pembagian kelompok diferensiasi & kontrak belajar).
   - "kegiatanInti": menerapkan sintaks resmi metode pertemuan tersebut (5 tahap). Pada setiap tahap sintaks:
     * "aktivitasGuru": minimal 3 kalimat konkret menyebut istilah/konsep teknis materi "${input.subject}", pertanyaan penuntun (scaffolding), demonstrasi/stimulus/LKPD spesifik, serta bimbingan diferensiasi proses & penguatan konsep (DILARANG kalimat generik singkat).
     * "aktivitasSiswa": minimal 2-3 kalimat aksi eksploratif konkret (menganalisis data/kasus materi, berdiskusi, menguji argumen, menyusun solusi).
     * "fokusMendalam": dimensi Deep Learning (Mindful/Meaningful/Joyful/Diferensiasi).
   - "kegiatanPenutup" (durasi "15 Menit", 5-6 langkah operasional: Simpulan bersama, Refleksi metakognitif siswa, Exit ticket/kuis cepat, Apresiasi & umpan balik, Tindak lanjut remedial/pengayaan & info pertemuan berikutnya, Doa & salam).

SKEMA JSON WAJIB:
{
  "identitas": {
    "namaSekolah": ${JSON.stringify(schoolName)},
    "npsn": ${JSON.stringify(schoolNpsn)},
    "alamatSekolah": ${JSON.stringify(schoolAddress)},
    "namaGuru": ${JSON.stringify(teacherName)},
    "nipGuru": ${JSON.stringify(teacherNip)},
    "mataPelajaran": ${JSON.stringify(input.subject)},
    "fase": ${JSON.stringify(targetGrade)},
    "alokasiWaktu": ${JSON.stringify(timeAllocation)},
    "jumlahPertemuan": ${totalMeetings},
    "tahunPelajaran": ${JSON.stringify(academicYear)},
    "semester": ${JSON.stringify(currentSemester)},
    "namaKepsek": ${JSON.stringify(headmaster)},
    "nipKepsek": ${JSON.stringify(headmasterNip)},
    "metodeGabungan": ${JSON.stringify(meetingMethodsDesc)},
    "tanggalCetak": ${JSON.stringify(input.tanggalCetak || '')}
  },
  "capaianPembelajaran": ${JSON.stringify(input.cp)},
  "elemenCp": "Elemen/domain utama CP",
  "tujuanPembelajaran": ["TP 1 terukur dengan KKO", "TP 2 terukur dengan KKO", "TP 3 terukur dengan KKO"],
  "kriteriaKetercapaianTujuanPembelajaran": [
    {
      "aspek": "Indikator ketercapaian spesifik TP 1",
      "sangatMahir": "Kriteria skor 86-100",
      "mahir": "Kriteria skor 71-85",
      "berkembang": "Kriteria skor 56-70",
      "perluBimbingan": "Kriteria skor <56"
    }
  ],
  "pemahamanBermakna": "Intisari pemahaman bermakna kontekstual",
  "pertanyaanPemantik": ["Pertanyaan 1?", "Pertanyaan 2?", "Pertanyaan 3?"],
  "dimensiProfilLulusan": [
    "Keimanan dan Ketakwaan terhadap Tuhan YME: ...",
    "Kewargaan: ...",
    "Penalaran Kritis: ...",
    "Kreativitas: ...",
    "Kolaborasi: ...",
    "Kemandirian: ...",
    "Kesehatan: ...",
    "Komunikasi: ..."
  ],
  "prinsipPembelajaranMendalam": {
    "mindful": "...",
    "meaningful": "...",
    "joyful": "..."
  },
  "saranaPrasarana": {
    "media": ["..."],
    "alatBahan": ["..."],
    "sumberBelajar": ["..."]
  },
  "modelMetode": {
    "nama": ${JSON.stringify(meetingMethodsDesc)},
    "alasanPemilihan": "Alasan pedagogis pemilihan metode",
    "sintaksUtama": ["Tahap 1", "Tahap 2", "Tahap 3"]
  },
  "pertemuan": [
    {
      "nomor": 1,
      "topik": "Topik spesifik pertemuan 1",
      "metode": ${JSON.stringify(meetingMethods[0] || methodChosen)},
      "alokasiWaktu": ${JSON.stringify(is5JP ? '2 x 45 Menit (2 JP)' : timeAllocation)},
      "tujuanPertemuan": "Tujuan spesifik pertemuan 1",
      "kegiatanPendahuluan": {
        "durasi": "15 Menit",
        "langkah": ["1. Orientasi & doa...", "2. Presensi & kesiapan...", "3. Mindfulness/STOP...", "4. Apersepsi...", "5. Pertanyaan pemantik...", "6. Penyampaian TP & asesmen...", "7. Pembagian kelompok & kontrak belajar..."]
      },
      "kegiatanInti": {
        "durasi": "60 Menit",
        "metode": ${JSON.stringify(meetingMethods[0] || methodChosen)},
        "sintaks": [
          {
            "tahap": "Tahap 1 sintaks metode",
            "aktivitasGuru": "Uraian rinci aktivitas guru minimal 3 kalimat terkait konsep spesifik materi.",
            "aktivitasSiswa": "Uraian konkret aktivitas eksploratif siswa.",
            "fokusMendalam": "Mindful Critical Inquiry"
          }
        ]
      },
      "kegiatanPenutup": {
        "durasi": "15 Menit",
        "langkah": ["1. Simpulan bersama...", "2. Refleksi metakognisi...", "3. Exit ticket/kuis cepat...", "4. Apresiasi & umpan balik...", "5. Tindak lanjut & info pertemuan berikutnya...", "6. Doa & salam..."]
      }
    }
  ],
  "asesmen": {
    "diagnostik": { "teknik": "...", "instrumen": "..." },
    "formatif": { "teknik": "...", "instrumen": "...", "fokus": "..." },
    "sumatif": { "teknik": "...", "instrumen": "...", "fokus": "..." },
    "rubrik": [
      { "aspek": "Penguasaan Konsep & Analisis", "sangatMahir": "...", "mahir": "...", "berkembang": "...", "perluBimbingan": "..." },
      { "aspek": "Kolaborasi & Partisipasi", "sangatMahir": "...", "mahir": "...", "berkembang": "...", "perluBimbingan": "..." },
      { "aspek": "Kreativitas & Komunikasi", "sangatMahir": "...", "mahir": "...", "berkembang": "...", "perluBimbingan": "..." }
    ]
  },
  "pengayaanRemedial": { "pengayaan": "...", "remedial": "..." },
  "refleksi": {
    "refleksiSiswa": ["Pertanyaan refleksi siswa 1", "Pertanyaan refleksi siswa 2", "Pertanyaan refleksi siswa 3"],
    "refleksiGuru": ["Pertanyaan refleksi guru 1", "Pertanyaan refleksi guru 2", "Pertanyaan refleksi guru 3"]
  },
  "lampiran": {
    "lkpd": {
      "judul": "LKPD Pembelajaran Mendalam",
      "petunjuk": "...",
      "tugasLangkah": ["1. ...", "2. ...", "3. ...", "4. ..."],
      "studiKasusSoal": "Studi kasus nyata menantang sesuai topik"
    },
    "bahanBacaan": "Ringkasan bahan bacaan konsep inti materi",
    "glosarium": [{ "istilah": "Istilah 1", "definisi": "Definisi 1" }, { "istilah": "Istilah 2", "definisi": "Definisi 2" }],
    "daftarPustaka": ["Kemendikbudristek. (2024). Buku Panduan Guru dan Siswa SMA.", "Referensi ilmiah relevan lainnya."]
  }
}`;
}
