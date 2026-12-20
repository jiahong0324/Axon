import { useState } from 'react'
import { Link } from 'react-router-dom'
import SEO from '../components/SEO'
import { useLanguage } from '../components/LanguageProvider'
import { Shield, Lock, Database, Sparkles, AlertTriangle, Globe } from 'lucide-react'

const COPY = {
  en: {
    badge: 'Student Privacy Commitment • Malaysia PDPA',
    title: 'Privacy Policy',
    lastModified: 'Last modified: November 2026 • Effective upon access or registration',
    terms: 'Terms of Service',
    home: 'Home',
    guarantees: [
      {
        title: 'Zero Data Selling',
        desc: 'We never sell, rent, license, or monetize student records to advertisers or third parties.',
      },
      {
        title: 'Private AI Assistance',
        desc: 'Your notes and study prompts are never used to train public generative AI foundation models.',
      },
      {
        title: 'Encrypted & Masked',
        desc: 'Row-Level Security (RLS) isolates your data, and sensitive inputs are masked in diagnostic replays.',
      },
    ],
    s1Title: 'Introduction & Scope',
    s1P1: 'At Axon, we believe educational productivity tools should protect students rather than exploit them. This Privacy Policy is issued in accordance with the Malaysian Personal Data Protection Act 2010 (PDPA) and details how Axon (“we”, “us”, or “our”) collects, handles, stores, and protects personal and academic information when you use our web application, progressive web app, AI Study Helper, and related services (collectively, the “Service”).',
    s1P2: 'By using Axon, you agree to the practices described in this Privacy Policy. If you do not agree with any part of this Policy, you should discontinue using the Service.',
    s2Title: 'Information We Collect',
    s2Intro: 'We collect only information necessary to deliver, maintain, and troubleshoot your digital academic workspace:',
    s2Items: [
      { label: 'Account Credentials:', text: 'Full name, email address, cryptographically hashed passwords, and profile preferences provided during registration or OAuth sign-in.' },
      { label: 'Academic & Coursework Data:', text: 'Course codes, class schedules, lecture locations, professor names, assignment descriptions, due dates, exam dates, syllabus notes, and grade simulation inputs.' },
      { label: 'AI Helper Prompts & Uploads:', text: 'Text prompts, study questions, equations, and timetable screenshot images you elect to upload to the AI Study Helper or OCR parser for real-time analysis.' },
      { label: 'Device, Performance & Interaction Telemetry (Datadog):', text: 'Selected theme, language choice, browser type, operating system, IP address, page load metrics, error logs, and anonymized/masked interaction events (clicks, scrolling, navigation paths, and session replays) collected via Datadog Real User Monitoring (RUM) strictly for operational stability and debugging.' },
    ],
    s3Title: 'Prohibition on Sensitive Personal Data',
    s3Warn: 'USER RESTRICTION: PROHIBITION ON SENSITIVE PERSONAL DATA',
    s3Intro: 'You are STRICTLY FORBIDDEN from uploading, storing, or transmitting through Axon (including in notes, assignment titles, or AI prompts) any:',
    s3Items: [
      'Government identification numbers, MyKad/NRIC numbers, or passport numbers.',
      'Payment card numbers, banking credentials, or financial account details.',
      'Medical records, health diagnosis data, or biometric data.',
      'Confidential, classified, or leaked examination papers and grading keys.',
    ],
    s3Disclaimer: 'Axon disclaims all liability and legal responsibility if a user elects to upload prohibited sensitive information.',
    s4Title: 'How We Use Your Data',
    s4Intro: 'Your information is utilized solely to provide, operate, and maintain the Service:',
    s4Items: [
      'To render your interactive timetable, assignment lists, exam countdowns, and GPA simulations.',
      'To deliver scheduled deadline reminders and class alerts to your device.',
      'To generate on-demand study flashcards, summary breakdowns, and concept explanations via the AI Study Helper.',
      'To synchronize data across your smartphone, tablet, and computer.',
      'To monitor application performance, diagnose technical errors, and remediate bugs or security anomalies.',
    ],
    s5Title: 'Security Safeguards & Inherent Risk Disclaimer',
    s5Intro: 'We implement defense-in-depth, industry-standard technical safeguards to protect your personal information:',
    s5Items: [
      { label: 'Encryption in Transit:', text: 'All web traffic is encrypted with Transport Layer Security (TLS 1.3 / HTTPS).' },
      { label: 'Encryption at Rest:', text: 'Database volumes are protected with AES-256 standard encryption.' },
      { label: 'Row-Level Security (RLS):', text: 'Multi-tenant database policies ensure students cannot access records belonging to other users.' },
      { label: 'Session Replay Privacy Masking:', text: 'Datadog RUM is configured with full default text & input masking (defaultPrivacyLevel: "mask") alongside DOM privacy masks (dd-privacy-mask) on sensitive profile, academic, and AI chat areas so personal records and inputs are obscured.' },
    ],
    s5WarnTitle: 'NO WARRANTY OF ABSOLUTE IMMUNITY:',
    s5WarnBody: 'WHILE WE EMPLOY COMMERCIAL-GRADE SECURITY PRACTICES, NO METHOD OF TRANSMISSION OVER THE INTERNET OR CLOUD STORAGE CAN BE GUARANTEED AS 100% SECURE. WE CANNOT AND DO NOT WARRANT IMMUNITY FROM UNFORESEEN CYBERATTACKS, ZERO-DAY EXPLOITS, THIRD-PARTY INTERCEPTIONS, OR COMPROMISED USER PASSWORDS. YOU STORE INFORMATION IN AXON AT YOUR OWN RISK.',
    s6Title: 'Third-Party Sub-processors & Cross-Border Transfer',
    s6Intro: 'To provide and monitor the Service, we partner with enterprise-grade cloud infrastructure providers acting as our data processors:',
    s6Items: [
      { label: 'Supabase:', text: 'Cloud database hosting, authentication management, and database backups.' },
      { label: 'Vercel:', text: 'Front-end web application hosting and edge content delivery network (CDN).' },
      { label: 'Datadog, Inc. (US5 Region — us5.datadoghq.com):', text: 'Real User Monitoring (RUM), Session Replay, and AI/API telemetry logs used strictly to monitor performance, stability, and error diagnostics. Sensitive form inputs and personal identifiers are masked before/during replay capture.' },
      { label: 'Enterprise AI Providers:', text: 'API endpoints providing natural language processing for the AI Study Helper. Our partners operate under strict zero-data-retention training policies.' },
    ],
    s6Transfer: 'Cross-Border Data Transfer (PDPA): Because our cloud infrastructure and monitoring partners (including Datadog in the United States) operate servers outside Malaysia, your data may be transferred to, processed, and stored in jurisdictions outside Malaysia under contractual and technical safeguards. Axon disclaims liability for external outages, security incidents, or technical failures occurring on third-party cloud infrastructure outside our direct control.',
    s7Title: 'Data Retention & Guest Mode Ephemeral Storage',
    s7P1: 'Personal data is retained only for as long as your account remains active or until you request account deletion. Diagnostic and Datadog telemetry logs are retained only for short operational troubleshooting windows.',
    s7P2Prefix: 'Guest Mode Warning:',
    s7P2Mid: 'Guest mode creates a temporary anonymous preview session cached in your browser (',
    s7P2Suffix: ') with temporary cloud storage tied to that browser session. Signing out, clearing browser data, using incognito windows, or switching devices will make unexported guest records inaccessible. Axon accepts no responsibility for lost guest records.',
    s8Title: 'Cookies & Local Preferences',
    s8P1: 'Axon does not use invasive third-party cross-site advertising trackers or advertising pixels. We use standard browser local storage and essential operational cookies solely to store functional state (active session tokens, dark/light theme, accent color, language preferences) and to support application performance monitoring via Datadog.',
    s9Title: 'Your Rights & Permanent Data Erasure',
    s9Intro: 'Under the Malaysian PDPA, you maintain ownership of your personal and academic data. You have the right to:',
    s9Items: [
      { label: 'Access:', text: 'View all coursework and profile information in your student dashboard.' },
      { label: 'Correction:', text: 'Edit, update, or revise any schedule or personal entry.' },
      { label: 'Erasure & Consent Withdrawal:', text: 'Delete your account and purge all associated database records, or contact us to withdraw consent for non-essential processing.' },
    ],
    s9Foot: 'You can manage your data directly from the student Settings screen or request permanent account deletion via our contact channels.',
    s10Title: 'Age Eligibility & Minor Protection',
    s10P1: 'Axon is designed for university, college, and secondary students. The Service is not directed to individuals under 13 years of age. Users under the age of majority should obtain consent from a parent or legal guardian prior to registering an account or uploading study data. If we discover that a child under 13 has provided personal data without parental authorization, we will promptly terminate the account and purge their data.',
    s11Title: 'Changes to this Policy',
    s11P1: 'We reserve the right to revise or update this Privacy Policy at our discretion at any time. Any changes will become effective immediately upon posting to the Service. Your continued use of the Service following any revisions signifies your acceptance of the updated Privacy Policy.',
    s12Title: 'Contact Us',
    s12P1: 'If you have questions, data access/correction requests, or concerns regarding this Privacy Policy or your personal data under the Malaysian PDPA, please email us at',
    s12Or: 'or reach us via our',
    contactForm: 'Contact Form',
    viewTerms: '← View Terms and Conditions of Use',
    signIn: 'Back to Sign In',
    createAccount: 'Create Free Account',
  },
  bm: {
    badge: 'Komitmen Privasi Pelajar • PDPA Malaysia',
    title: 'Dasar Privasi',
    lastModified: 'Dikemas kini: November 2026 • Berkuat kuasa serta-merta semasa akses atau pendaftaran',
    terms: 'Terma Perkhidmatan',
    home: 'Laman Utama',
    guarantees: [
      {
        title: 'Tiada Penjualan Data',
        desc: 'Kami tidak pernah menjual, menyewa, melesenkan, atau memonetisasi rekod pelajar kepada pengiklan atau pihak ketiga.',
      },
      {
        title: 'Bantuan AI Peribadi',
        desc: 'Nota dan pertanyaan pembelajaran anda tidak pernah digunakan untuk melatih model AI generatif awam.',
      },
      {
        title: 'Disulitkan & Disamarkan',
        desc: 'Keselamatan Peringkat Baris (RLS) mengasingkan data anda, dan input sensitif disamarkan dalam rakaman diagnostik.',
      },
    ],
    s1Title: 'Pengenalan & Skop',
    s1P1: 'Di Axon, kami percaya alat produktiviti pendidikan harus melindungi pelajar. Dasar Privasi ini dikeluarkan selaras dengan Akta Perlindungan Data Peribadi 2010 (PDPA) Malaysia dan memperincikan bagaimana Axon (“kami”) mengumpul, mengendalikan, menyimpan, dan melindungi maklumat peribadi serta akademik anda apabila anda menggunakan aplikasi web, aplikasi web progresif (PWA), Pembantu Pembelajaran AI, dan perkhidmatan berkaitan kami (secara kolektif, “Perkhidmatan”).',
    s1P2: 'Dengan menggunakan Axon, anda bersetuju dengan amalan yang diterangkan dalam Dasar Privasi ini. Jika anda tidak bersetuju dengan mana-mana bahagian Dasar ini, anda hendaklah berhenti menggunakan Perkhidmatan.',
    s2Title: 'Maklumat yang Kami Kumpul',
    s2Intro: 'Kami hanya mengumpul maklumat yang diperlukan untuk menyediakan, menyelenggara, dan menyelesaikan masalah ruang kerja akademik digital anda:',
    s2Items: [
      { label: 'Kelayakan Akaun:', text: 'Nama penuh, alamat e-mel, kata laluan yang dicincang secara kriptografi, dan keutamaan profil yang diberikan semasa pendaftaran atau log masuk OAuth.' },
      { label: 'Data Akademik & Kerja Kursus:', text: 'Kod kursus, jadual kelas, lokasi kuliah, nama pensyarah, penerangan tugasan, tarikh akhir, tarikh peperiksaan, nota silibus, dan input simulasi gred.' },
      { label: 'Pertanyaan & Muat Naik Pembantu AI:', text: 'Teks pertanyaan, soalan pembelajaran, persamaan, dan imej tangkapan skrin jadual waktu yang anda pilih untuk dimuat naik ke Pembantu Pembelajaran AI atau penghurai OCR untuk analisis masa nyata.' },
      { label: 'Telemetri Peranti, Prestasi & Interaksi (Datadog):', text: 'Tema pilihan, pilihan bahasa, jenis pelayar, sistem pengendalian, alamat IP, metrik pemuatan halaman, log ralat, dan data interaksi yang disamarkan (klik, tatalan, laluan navigasi, serta rakaman sesi) yang dikumpul melalui Datadog Real User Monitoring (RUM) khusus untuk kestabilan operasi dan penyahpepijatan.' },
    ],
    s3Title: 'Larangan Terhadap Data Peribadi Sensitif',
    s3Warn: 'SEKATAN PENGGUNA: LARANGAN DATA PERIBADI SENSITIF',
    s3Intro: 'Anda DILARANG KERAS daripada memuat naik, menyimpan, atau menghantar melalui Axon (termasuk dalam nota, tajuk tugasan, atau pertanyaan AI) sebarang:',
    s3Items: [
      'Nombor pengenalan kerajaan, nombor MyKad/NRIC, atau nombor pasport.',
      'Nombor kad pembayaran, kelayakan perbankan, atau butiran akaun kewangan.',
      'Rekod perubatan, data diagnosis kesihatan, atau data biometrik.',
      'Kertas peperiksaan dan skema pemarkahan yang sulit, terperingkat, atau bocor.',
    ],
    s3Disclaimer: 'Axon menafikan semua liabiliti dan tanggungjawab undang-undang sekiranya pengguna memilih untuk memuat naik maklumat sensitif yang dilarang.',
    s4Title: 'Bagaimana Kami Menggunakan Data Anda',
    s4Intro: 'Maklumat anda digunakan semata-mata untuk menyediakan, mengendalikan, dan menyelenggara Perkhidmatan:',
    s4Items: [
      'Untuk memaparkan jadual waktu interaktif, senarai tugasan, kiraan detik peperiksaan, dan simulasi PNGK anda.',
      'Untuk menghantar peringatan tarikh akhir berjadual dan makluman kelas ke peranti anda.',
      'Untuk menjana kad imbasan pembelajaran, ringkasan, dan penerangan konsep atas permintaan melalui Pembantu Pembelajaran AI.',
      'Untuk menyegerakkan data merentas telefon pintar, tablet, dan komputer anda.',
      'Untuk memantau prestasi aplikasi, mengenal pasti ralat teknikal, serta membaiki pepijat atau anomali keselamatan.',
    ],
    s5Title: 'Langkah Keselamatan & Penafian Risiko',
    s5Intro: 'Kami melaksanakan perlindungan teknikal bertaraf industri secara berlapis untuk melindungi maklumat peribadi anda:',
    s5Items: [
      { label: 'Penyulitan Semasa Penghantaran:', text: 'Semua trafik web disulitkan dengan Transport Layer Security (TLS 1.3 / HTTPS).' },
      { label: 'Penyulitan Semasa Penyimpanan:', text: 'Volum pangkalan data dilindungi dengan penyulitan piawai AES-256.' },
      { label: 'Keselamatan Peringkat Baris (RLS):', text: 'Dasar pangkalan data berbilang penyewa memastikan pelajar tidak dapat mengakses rekod milik pengguna lain.' },
      { label: 'Penyamaran Privasi Rakaman Sesi:', text: 'Datadog RUM dikonfigurasikan dengan penyamaran teks dan input lalai penuh (defaultPrivacyLevel: "mask") serta penyamaran DOM (dd-privacy-mask) pada bahagian profil, akademik, dan perbualan AI supaya rekod peribadi dan input sulit disembunyikan.' },
    ],
    s5WarnTitle: 'TIADA JAMINAN IMUNITI MUTLAK:',
    s5WarnBody: 'WALAUPUN KAMI MENGGUNAKAN AMALAN KESELAMATAN BERTARAF KOMERSIAL, TIADA KAEDAH PENGHANTARAN MELALUI INTERNET ATAU PENYIMPANAN AWAN YANG BOLEH DIJAMIN 100% SELAMAT. KAMI TIDAK MENJAMIN IMUNITI DARIPADA SERANGAN SIBER YANG TIDAK DIJANGKA, EKSPLOITASI HARI-SIFAR, PINTASAN PIHAK KETIGA, ATAU KATA LALUAN PENGGUNA YANG TERJEJAS. ANDA MENYIMPAN MAKLUMAT DALAM AXON ATAS RISIKO ANDA SENDIRI.',
    s6Title: 'Sub-pemproses Pihak Ketiga & Pemindahan Merentas Sempadan',
    s6Intro: 'Untuk menyediakan dan memantau Perkhidmatan, kami bekerjasama dengan penyedia infrastruktur awan bertaraf perusahaan selaku pemproses data kami:',
    s6Items: [
      { label: 'Supabase:', text: 'Pengehosan pangkalan data awan, pengurusan pengesahan, dan sandaran pangkalan data.' },
      { label: 'Vercel:', text: 'Pengehosan aplikasi web bahagian hadapan dan rangkaian penghantaran kandungan (CDN).' },
      { label: 'Datadog, Inc. (Wilayah US5 — us5.datadoghq.com):', text: 'Real User Monitoring (RUM), Rakaman Sesi (Session Replay), dan log telemetri AI/API yang digunakan khusus untuk memantau prestasi, kestabilan, dan diagnostik ralat. Input borang sensitif dan pengecam peribadi disamarkan sebelum/semasa rakaman sesi.' },
      { label: 'Penyedia AI Perusahaan:', text: 'Titik akhir API yang menyediakan pemprosesan bahasa semula jadi untuk Pembantu Pembelajaran AI. Rakan kongsi kami beroperasi di bawah dasar pengekalan data sifar untuk latihan model.' },
    ],
    s6Transfer: 'Pemindahan Data Merentas Sempadan (PDPA): Memandangkan infrastruktur awan dan rakan pemantauan kami (termasuk Datadog di Amerika Syarikat) mengendalikan pelayan di luar Malaysia, data anda mungkin dipindahkan, diproses, dan disimpan di bidang kuasa di luar Malaysia di bawah perlindungan kontrak dan teknikal. Axon menafikan liabiliti bagi gangguan luaran, insiden keselamatan, atau kegagalan teknikal yang berlaku pada infrastruktur awan pihak ketiga di luar kawalan langsung kami.',
    s7Title: 'Pengekalan Data & Penyimpanan Sementara Mod Tetamu',
    s7P1: 'Data peribadi dikekalkan hanya selagi akaun anda kekal aktif atau sehingga anda memohon pemadaman akaun. Log diagnostik dan telemetri Datadog hanya disimpan untuk tempoh penyelesaian masalah operasi yang singkat.',
    s7P2Prefix: 'Amaran Mod Tetamu:',
    s7P2Mid: 'Mod tetamu mencipta sesi pratonton tanpa nama sementara yang disimpan dalam cache pelayar anda (',
    s7P2Suffix: ') bersama storan awan sementara yang terikat pada sesi tersebut. Log keluar, mengosongkan data pelayar, menggunakan tetingkap inkognito, atau menukar peranti akan menyebabkan rekod tetamu yang tidak dieksport tidak lagi boleh diakses. Axon tidak bertanggungjawab atas rekod tetamu yang hilang.',
    s8Title: 'Kuki & Keutamaan Tempatan',
    s8P1: 'Axon tidak menggunakan penjejak pengiklanan merentas laman pihak ketiga yang invasif atau piksel pengiklanan. Kami menggunakan penyimpanan tempatan pelayar dan kuki operasi penting semata-mata untuk menyimpan keadaan berfungsi (token sesi aktif, tema gelap/cerah, warna aksen, keutamaan bahasa) serta menyokong pemantauan prestasi aplikasi melalui Datadog.',
    s9Title: 'Hak Anda & Pemadaman Data Kekal',
    s9Intro: 'Di bawah PDPA Malaysia, anda mengekalkan pemilikan ke atas data peribadi dan akademik anda. Anda berhak untuk:',
    s9Items: [
      { label: 'Akses:', text: 'Melihat semua maklumat kerja kursus dan profil dalam papan pemuka pelajar anda.' },
      { label: 'Pembetulan:', text: 'Mengedit, mengemas kini, atau menyemak sebarang jadual atau entri peribadi.' },
      { label: 'Pemadaman & Penarikan Balik Persetujuan:', text: 'Memadam akaun anda dan menghapuskan semua rekod pangkalan data berkaitan, atau menghubungi kami untuk menarik balik persetujuan bagi pemprosesan tidak penting.' },
    ],
    s9Foot: 'Anda boleh mengurus data anda secara terus dari skrin Tetapan pelajar atau memohon pemadaman akaun kekal melalui saluran hubungan kami.',
    s10Title: 'Kelayakan Umur & Perlindungan Kanak-kanak',
    s10P1: 'Axon direka untuk pelajar universiti, kolej, dan sekolah menengah. Perkhidmatan ini tidak ditujukan kepada individu di bawah umur 13 tahun. Pengguna di bawah umur dewasa hendaklah mendapatkan persetujuan ibu bapa atau penjaga yang sah sebelum mendaftar akaun atau memuat naik data pembelajaran. Sekiranya kami mendapati kanak-kanak di bawah umur 13 tahun telah memberikan data peribadi tanpa kebenaran ibu bapa, kami akan menamatkan akaun tersebut dan memadamkan datanya dengan segera.',
    s11Title: 'Perubahan kepada Dasar Ini',
    s11P1: 'Kami berhak untuk menyemak atau mengemas kini Dasar Privasi ini mengikut budi bicara kami pada bila-bila masa. Sebarang perubahan akan berkuat kuasa serta-merta selepas disiarkan di Perkhidmatan. Penggunaan Perkhidmatan secara berterusan selepas sebarang semakan menandakan penerimaan anda terhadap Dasar Privasi yang dikemas kini.',
    s12Title: 'Hubungi Kami',
    s12P1: 'Jika anda mempunyai soalan, permohonan akses/pembetulan data, atau kebimbangan mengenai Dasar Privasi ini atau data peribadi anda di bawah PDPA Malaysia, sila e-mel kami di',
    s12Or: 'atau hubungi kami melalui',
    contactForm: 'Borang Hubungi Kami',
    viewTerms: '← Lihat Terma dan Syarat Penggunaan',
    signIn: 'Kembali ke Log Masuk',
    createAccount: 'Cipta Akaun Percuma',
  },
}

export default function PrivacyPage() {
  const { language } = useLanguage()
  const [policyLang, setPolicyLang] = useState(() => (language === 'bm' ? 'bm' : 'en'))
  const c = COPY[policyLang]

  return (
    <>
      <SEO
        title={`${c.title} | Axon`}
        description="Learn how Axon protects your academic records, encrypts your data, and complies with Malaysia PDPA including Datadog diagnostic privacy controls."
        keywords="Axon privacy policy, Malaysia PDPA, student data security, Datadog privacy, encrypted student dashboard"
      />
      <main
        className="h-screen h-[100dvh] overflow-y-auto overscroll-contain bg-[radial-gradient(circle_at_top,#E0E7FF,#EEF4FB_55%)] text-slate-900 dark:bg-[radial-gradient(circle_at_top,#1E1040,#0F172A_55%)] dark:text-white px-4 py-10 transition-colors duration-300"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        <div className="mx-auto max-w-4xl glass rounded-3xl p-6 sm:p-10 shadow-2xl mb-12">
          {/* Header */}
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-white/10 pb-6">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-3.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 mb-2">
                <Shield className="h-3.5 w-3.5" /> {c.badge}
              </div>
              <h1 className="text-3xl font-extrabold font-heading text-slate-950 dark:text-white">{c.title}</h1>
              <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                {c.lastModified}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-slate-900/70 p-1 text-xs font-semibold">
                <Globe className="mx-1.5 h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                <button
                  type="button"
                  onClick={() => setPolicyLang('en')}
                  className={`rounded-lg px-2.5 py-1 transition-colors ${
                    policyLang === 'en'
                      ? 'bg-theme-500 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setPolicyLang('bm')}
                  className={`rounded-lg px-2.5 py-1 transition-colors ${
                    policyLang === 'bm'
                      ? 'bg-theme-500 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Bahasa Melayu
                </button>
              </div>
              <Link to="/terms" className="btn-ghost text-sm">{c.terms}</Link>
              <Link to="/" className="btn-secondary text-sm">{c.home}</Link>
            </div>
          </div>

          {/* Core Guarantees Banner */}
          <div className="mb-8 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white/60 dark:bg-slate-900/60 p-4">
              <Lock className="h-5 w-5 text-theme-500 mb-2" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{c.guarantees[0].title}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{c.guarantees[0].desc}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white/60 dark:bg-slate-900/60 p-4">
              <Sparkles className="h-5 w-5 text-amber-500 mb-2" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{c.guarantees[1].title}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{c.guarantees[1].desc}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white/60 dark:bg-slate-900/60 p-4">
              <Database className="h-5 w-5 text-emerald-500 mb-2" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{c.guarantees[2].title}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{c.guarantees[2].desc}</p>
            </div>
          </div>

          {/* Policy Sections */}
          <div className="space-y-8 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            <section>
              <h2 className="text-lg font-bold text-slate-950 dark:text-white mb-2 flex items-center gap-2">
                <span className="font-heading text-theme-600 dark:text-theme-400">1.</span> {c.s1Title}
              </h2>
              <p className="mb-2">{c.s1P1}</p>
              <p>{c.s1P2}</p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-950 dark:text-white mb-2 flex items-center gap-2">
                <span className="font-heading text-theme-600 dark:text-theme-400">2.</span> {c.s2Title}
              </h2>
              <p className="mb-2">{c.s2Intro}</p>
              <ul className="list-disc pl-5 space-y-2 text-slate-600 dark:text-slate-400">
                {c.s2Items.map((item) => (
                  <li key={item.label}>
                    <strong className="text-slate-800 dark:text-slate-200">{item.label}</strong> {item.text}
                  </li>
                ))}
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-950 dark:text-white mb-2 flex items-center gap-2">
                <span className="font-heading text-theme-600 dark:text-theme-400">3.</span> {c.s3Title}
              </h2>
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-2">
                <p className="font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4" /> {c.s3Warn}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">{c.s3Intro}</p>
                <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                  {c.s3Items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mt-1">{c.s3Disclaimer}</p>
              </div>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-950 dark:text-white mb-2 flex items-center gap-2">
                <span className="font-heading text-theme-600 dark:text-theme-400">4.</span> {c.s4Title}
              </h2>
              <p className="mb-2">{c.s4Intro}</p>
              <ul className="list-disc pl-5 space-y-1.5 text-slate-600 dark:text-slate-400">
                {c.s4Items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-950 dark:text-white mb-2 flex items-center gap-2">
                <span className="font-heading text-theme-600 dark:text-theme-400">5.</span> {c.s5Title}
              </h2>
              <p className="mb-2">{c.s5Intro}</p>
              <ul className="list-disc pl-5 space-y-1.5 text-slate-600 dark:text-slate-400 mb-3">
                {c.s5Items.map((item) => (
                  <li key={item.label}>
                    <strong>{item.label}</strong> {item.text}
                  </li>
                ))}
              </ul>
              <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                <strong className="text-red-700 dark:text-red-300 uppercase block mb-1">
                  {c.s5WarnTitle}
                </strong>
                {c.s5WarnBody}
              </div>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-950 dark:text-white mb-2 flex items-center gap-2">
                <span className="font-heading text-theme-600 dark:text-theme-400">6.</span> {c.s6Title}
              </h2>
              <p className="mb-2">{c.s6Intro}</p>
              <ul className="list-disc pl-5 space-y-1.5 text-slate-600 dark:text-slate-400 mb-2">
                {c.s6Items.map((item) => (
                  <li key={item.label}>
                    <strong>{item.label}</strong> {item.text}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-slate-600 dark:text-slate-400">{c.s6Transfer}</p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-950 dark:text-white mb-2 flex items-center gap-2">
                <span className="font-heading text-theme-600 dark:text-theme-400">7.</span> {c.s7Title}
              </h2>
              <p className="mb-2">{c.s7P1}</p>
              <p>
                <strong>{c.s7P2Prefix}</strong> {c.s7P2Mid}
                <code className="rounded bg-slate-200 dark:bg-slate-800 px-1 py-0.5 text-xs">localStorage</code>
                {c.s7P2Suffix}
              </p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-950 dark:text-white mb-2 flex items-center gap-2">
                <span className="font-heading text-theme-600 dark:text-theme-400">8.</span> {c.s8Title}
              </h2>
              <p>{c.s8P1}</p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-950 dark:text-white mb-2 flex items-center gap-2">
                <span className="font-heading text-theme-600 dark:text-theme-400">9.</span> {c.s9Title}
              </h2>
              <p className="mb-2">{c.s9Intro}</p>
              <ul className="list-disc pl-5 space-y-1.5 text-slate-600 dark:text-slate-400 mb-2">
                {c.s9Items.map((item) => (
                  <li key={item.label}>
                    <strong className="text-slate-800 dark:text-slate-200">{item.label}</strong> {item.text}
                  </li>
                ))}
              </ul>
              <p className="text-xs text-slate-600 dark:text-slate-400">{c.s9Foot}</p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-950 dark:text-white mb-2 flex items-center gap-2">
                <span className="font-heading text-theme-600 dark:text-theme-400">10.</span> {c.s10Title}
              </h2>
              <p>{c.s10P1}</p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-950 dark:text-white mb-2 flex items-center gap-2">
                <span className="font-heading text-theme-600 dark:text-theme-400">11.</span> {c.s11Title}
              </h2>
              <p>{c.s11P1}</p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-slate-950 dark:text-white mb-2 flex items-center gap-2">
                <span className="font-heading text-theme-600 dark:text-theme-400">12.</span> {c.s12Title}
              </h2>
              <p>
                {c.s12P1}{' '}
                <a href="mailto:support@axon.app" className="text-theme-600 dark:text-theme-400 font-semibold hover:underline">
                  support@axon.app
                </a>{' '}
                {c.s12Or}{' '}
                <Link to="/contact" className="text-theme-600 dark:text-theme-400 font-semibold hover:underline">
                  {c.contactForm}
                </Link>
                .
              </p>
            </section>
          </div>

          {/* Footer Actions */}
          <div className="mt-10 pt-6 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-4">
            <Link to="/terms" className="text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-theme-600 dark:hover:text-white">
              {c.viewTerms}
            </Link>
            <div className="flex items-center gap-3">
              <Link to="/login" className="btn-ghost text-sm">
                {c.signIn}
              </Link>
              <Link to="/register" className="btn-primary text-sm">
                {c.createAccount}
              </Link>
            </div>
          </div>
        </div>
      </main>
    </>
  )
}
