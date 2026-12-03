const SEED_DATA = {
  laptopSubmissions: [
    {
      id: 's1',
      name: 'Ahmad Raziq',
      university: 'Universiti Malaya',
      course: 'Sarjana Muda Sains Komputer',
      courseCategory: 'CS',
      laptopBrand: 'ASUS',
      laptopModel: 'ROG Zephyrus G14',
      cpu: 'AMD Ryzen 9 6900HS',
      gpu: 'NVIDIA RTX 3050',
      ramGb: 16,
      storageGb: 512,
      priceRm: 4299,
      rating: 5,
      reviewText: 'Laptop ni memang beast untuk coding dan gaming. Compile project besar pun laju, tak pernah lag masa guna IntelliJ dan Docker serentak.',
      helpfulCount: 22,
      createdAt: '2025-09-15T10:30:00Z'
    },
    {
      id: 's2',
      name: 'Nurul Aisyah',
      university: 'Universiti Teknologi Malaysia',
      course: 'Sarjana Muda Kejuruteraan Perisian',
      courseCategory: 'CS',
      laptopBrand: 'Lenovo',
      laptopModel: 'ThinkPad E14 Gen 5',
      cpu: 'AMD Ryzen 5 7530U',
      gpu: null,
      ramGb: 16,
      storageGb: 512,
      priceRm: 3199,
      rating: 4,
      reviewText: 'Solid untuk programming harian. Keyboard ThinkPad memang terbaik untuk taip code lama-lama. Cuma GPU integrated je, tak boleh buat kerja 3D.',
      helpfulCount: 18,
      createdAt: '2025-10-02T14:15:00Z'
    },
    {
      id: 's3',
      name: 'Daniel Lee',
      university: 'Universiti Kebangsaan Malaysia',
      course: 'Sarjana Muda Sains Komputer (Multimedia)',
      courseCategory: 'CS',
      laptopBrand: 'Apple',
      laptopModel: 'MacBook Air M2',
      cpu: 'Apple M2',
      gpu: null,
      ramGb: 8,
      storageGb: 256,
      priceRm: 5499,
      rating: 4,
      reviewText: 'Battery tahan 15 jam lebih, silent fan, dan macOS stabil untuk development. Tapi RAM 8GB kadang tight kalau buka banyak Chrome tab sambil run Xcode.',
      helpfulCount: 15,
      createdAt: '2025-11-20T09:00:00Z'
    },
    {
      id: 's4',
      name: 'Muhammad Hafiz',
      university: 'Universiti Sains Malaysia',
      course: 'Sarjana Muda Kejuruteraan Mekanikal',
      courseCategory: 'Engineering',
      laptopBrand: 'MSI',
      laptopModel: 'GF63 Thin',
      cpu: 'Intel Core i5-12450H',
      gpu: 'NVIDIA RTX 3050',
      ramGb: 16,
      storageGb: 512,
      priceRm: 3799,
      rating: 4,
      reviewText: 'Boleh handle SolidWorks dan AutoCAD dengan lancar. GPU RTX 3050 cukup untuk rendering 3D basic. Fan agak bising bila load berat.',
      helpfulCount: 12,
      createdAt: '2025-08-10T16:45:00Z'
    },
    {
      id: 's5',
      name: 'Siti Nurhaliza',
      university: 'Universiti Putra Malaysia',
      course: 'Sarjana Muda Kejuruteraan Awam',
      courseCategory: 'Engineering',
      laptopBrand: 'HP',
      laptopModel: 'Pavilion Gaming 15',
      cpu: 'AMD Ryzen 7 5800H',
      gpu: 'NVIDIA RTX 3050',
      ramGb: 16,
      storageGb: 512,
      priceRm: 3999,
      rating: 5,
      reviewText: 'Terbaik untuk SAP2000 dan STAAD Pro. RAM 16GB sangat diperlukan untuk simulation. Harga berpatutan untuk spec yang ditawarkan.',
      helpfulCount: 20,
      createdAt: '2025-07-25T11:20:00Z'
    },
    {
      id: 's6',
      name: 'Iqbal Shah',
      university: 'Universiti Islam Antarabangsa Malaysia',
      course: 'Sarjana Muda Kejuruteraan Elektrik',
      courseCategory: 'Engineering',
      laptopBrand: 'Dell',
      laptopModel: 'Inspiron 15 3520',
      cpu: 'Intel Core i5-1235U',
      gpu: null,
      ramGb: 8,
      storageGb: 256,
      priceRm: 2599,
      rating: 3,
      reviewText: 'Boleh guna untuk MATLAB dan Proteus tapi agak slow bila buka simulation besar. Patut ambil yang 16GB RAM. Bajet student memang terhad.',
      helpfulCount: 8,
      createdAt: '2026-01-05T13:30:00Z'
    },
    {
      id: 's7',
      name: 'Aini Syafiqah',
      university: 'Universiti Teknologi MARA',
      course: 'Sarjana Muda Seni Reka Grafik',
      courseCategory: 'Art-Design',
      laptopBrand: 'Apple',
      laptopModel: 'MacBook Pro 14 M2 Pro',
      cpu: 'Apple M2 Pro',
      gpu: null,
      ramGb: 16,
      storageGb: 512,
      priceRm: 6999,
      rating: 5,
      reviewText: 'Skrin Liquid Retina XDR memang game changer untuk color grading. Adobe Creative Suite run macam butter. Pelaburan yang berbaloi untuk creative work.',
      helpfulCount: 25,
      createdAt: '2025-06-18T08:00:00Z'
    },
    {
      id: 's8',
      name: 'Rizal Kamal',
      university: 'Universiti Malaysia Sabah',
      course: 'Sarjana Muda Seni Kreatif (Animasi)',
      courseCategory: 'Art-Design',
      laptopBrand: 'ASUS',
      laptopModel: 'VivoBook Pro 15 OLED',
      cpu: 'AMD Ryzen 7 5800H',
      gpu: 'NVIDIA RTX 3050',
      ramGb: 16,
      storageGb: 512,
      priceRm: 4199,
      rating: 4,
      reviewText: 'Skrin OLED 100% DCI-P3 terbaik untuk kerja warna. Blender dan After Effects jalan smooth. Cuma battery cepat habis kalau guna GPU intensive.',
      helpfulCount: 14,
      createdAt: '2025-12-01T10:00:00Z'
    },
    {
      id: 's9',
      name: 'Farah Diana',
      university: 'Universiti Pendidikan Sultan Idris',
      course: 'Sarjana Muda Seni Reka Bentuk Grafik',
      courseCategory: 'Art-Design',
      laptopBrand: 'HP',
      laptopModel: 'ENVY 15',
      cpu: 'Intel Core i7-12700H',
      gpu: null,
      ramGb: 16,
      storageGb: 512,
      priceRm: 4599,
      rating: 3,
      reviewText: 'Okay untuk Photoshop dan Illustrator tapi GPU integrated struggle dengan Premiere Pro bila edit video 4K. Kalau fokus video editing, ambil yang ada GPU dedicated.',
      helpfulCount: 7,
      createdAt: '2026-02-14T15:00:00Z'
    },
    {
      id: 's10',
      name: 'Tan Wei Ming',
      university: 'Universiti Utara Malaysia',
      course: 'Sarjana Muda Perakaunan',
      courseCategory: 'Business-Humanities',
      laptopBrand: 'Acer',
      laptopModel: 'Swift 3 SF314',
      cpu: 'AMD Ryzen 5 5625U',
      gpu: null,
      ramGb: 8,
      storageGb: 256,
      priceRm: 2299,
      rating: 4,
      reviewText: 'Ringan, battery tahan 10 jam, dan cukup untuk Excel, Word, dan presentation. Tak perlu spec gila untuk kursus business. Laptop ni perfect.',
      helpfulCount: 16,
      createdAt: '2025-10-30T12:00:00Z'
    },
    {
      id: 's11',
      name: 'Priya Devi',
      university: 'Universiti Malaysia Sarawak',
      course: 'Sarjana Muda Sastera (Pengajian Bahasa)',
      courseCategory: 'Business-Humanities',
      laptopBrand: 'Lenovo',
      laptopModel: 'IdeaPad Slim 3',
      cpu: 'Intel Core i5-1235U',
      gpu: null,
      ramGb: 8,
      storageGb: 512,
      priceRm: 2499,
      rating: 4,
      reviewText: 'Sangat sesuai untuk penulisan dan research. Battery boleh tahan seharian tanpa charger. Keyboard comfortable untuk taip essay panjang.',
      helpfulCount: 10,
      createdAt: '2026-03-08T09:30:00Z'
    },
    {
      id: 's12',
      name: 'Amira Zahra',
      university: 'Universiti Malaya',
      course: 'Sarjana Muda Perniagaan Antarabangsa',
      courseCategory: 'Business-Humanities',
      laptopBrand: 'Apple',
      laptopModel: 'MacBook Air M1',
      cpu: 'Apple M1',
      gpu: null,
      ramGb: 8,
      storageGb: 256,
      priceRm: 4299,
      rating: 5,
      reviewText: 'Best investment ever. Silent, ringan, dan battery boleh tahan 18 jam. Semua kerja presentation dan assignment smooth. macOS ecosystem memang kemas.',
      helpfulCount: 19,
      createdAt: '2025-05-12T07:30:00Z'
    },
    {
      id: 's13',
      name: 'Khairul Anwar',
      university: 'Universiti Malaysia Perlis',
      course: 'Sarjana Muda Sains Komputer (Kejuruteraan Perisian)',
      courseCategory: 'CS',
      laptopBrand: 'Acer',
      laptopModel: 'Nitro 5 AN515',
      cpu: 'Intel Core i5-12500H',
      gpu: 'NVIDIA RTX 3050',
      ramGb: 16,
      storageGb: 512,
      priceRm: 3599,
      rating: 4,
      reviewText: 'Berbaloi untuk bajet student. Boleh code, compile, dan test app dengan lancar. GPU bonus untuk machine learning projects. Fan control bagus.',
      helpfulCount: 11,
      createdAt: '2026-04-20T14:00:00Z'
    },
    {
      id: 's14',
      name: 'Syahmi Aiman',
      university: 'Universiti Teknikal Malaysia Melaka',
      course: 'Sarjana Muda Kejuruteraan Mekanikal',
      courseCategory: 'Engineering',
      laptopBrand: 'Lenovo',
      laptopModel: 'Legion 5 15ACH6H',
      cpu: 'AMD Ryzen 7 5800H',
      gpu: 'NVIDIA RTX 4060',
      ramGb: 16,
      storageGb: 1024,
      priceRm: 5299,
      rating: 5,
      reviewText: 'Monster untuk CAD dan FEA simulation. RTX 4060 handle ANSYS macam nothing. Storage 1TB sangat berguna sebab file CAD memang besar. Highly recommended.',
      helpfulCount: 23,
      createdAt: '2026-05-01T11:00:00Z'
    },
    {
      id: 's15',
      name: 'Nurul Huda',
      university: 'Universiti Sains Malaysia',
      course: 'Sarjana Muda Seni Bina',
      courseCategory: 'Art-Design',
      laptopBrand: 'Dell',
      laptopModel: 'XPS 15 9530',
      cpu: 'Intel Core i7-13700H',
      gpu: 'NVIDIA RTX 3050',
      ramGb: 16,
      storageGb: 512,
      priceRm: 5999,
      rating: 4,
      reviewText: 'Skrin 3.5K OLED memang cantik untuk kerja architecture. Revit dan SketchUp jalan smooth. Build quality premium tapi harga memang tinggi sikit.',
      helpfulCount: 13,
      createdAt: '2026-06-10T08:45:00Z'
    }
  ],

  qaDiscussions: [
    {
      id: 'q1',
      questionTitle: 'Laptop bajet RM3000 sesuai untuk pelajar CS?',
      questionBody: 'Saya pelajar baru CS, bajet around RM3000. Nak tahu laptop apa yang boleh handle programming dan coding tanpa lag.',
      askedBy: 'Amirul Hakim',
      courseTag: 'CS',
      answers: [
        {
          id: 'a1',
          answerBody: 'Cuba tengok Acer Nitro 5 atau Lenovo ThinkPad E14. Dua-dua around RM3000-3500 dan cukup untuk programming.',
          answeredBy: 'Ahmad Raziq',
          createdAt: '2026-04-22T10:00:00Z'
        },
        {
          id: 'a2',
          answerBody: 'RAM 16GB wajib. Jangan ambil 8GB, nanti menyesal bila buka IDE + Docker + browser sekali.',
          answeredBy: 'Nurul Aisyah',
          createdAt: '2026-04-23T14:00:00Z'
        }
      ],
      createdAt: '2026-04-21T09:00:00Z'
    },
    {
      id: 'q2',
      questionTitle: 'MacBook sesuai ke untuk pelajar Kejuruteraan?',
      questionBody: 'Ramai kawan pakai Mac tapi dengar SolidWorks tak support macOS. Betul ke?',
      askedBy: 'Liyana Ismail',
      courseTag: 'Engineering',
      answers: [
        {
          id: 'a3',
          answerBody: 'Betul, SolidWorks dan AutoCAD versi penuh hanya ada di Windows. Kalau nak main safe, ambil Windows laptop.',
          answeredBy: 'Muhammad Hafiz',
          createdAt: '2026-05-02T09:00:00Z'
        }
      ],
      createdAt: '2026-05-01T15:00:00Z'
    },
    {
      id: 'q3',
      questionTitle: 'RAM 8GB cukup ke untuk Final Year Project?',
      questionBody: 'Laptop saya cuma 8GB RAM. Nak buat FYP machine learning, cukup ke atau perlu upgrade?',
      askedBy: 'Zulhilmi Roslan',
      courseTag: 'CS',
      answers: [
        {
          id: 'a4',
          answerBody: 'Kalau ML, memang tak cukup. Training model makan RAM banyak. Upgrade ke 16GB atau guna Google Colab.',
          answeredBy: 'Khairul Anwar',
          createdAt: '2026-05-15T11:00:00Z'
        },
        {
          id: 'a5',
          answerBody: 'Saya survive guna 8GB tapi kena tutup semua app lain. Kalau boleh upgrade, upgrade.',
          answeredBy: 'Daniel Lee',
          createdAt: '2026-05-16T08:00:00Z'
        }
      ],
      createdAt: '2026-05-14T16:00:00Z'
    },
    {
      id: 'q4',
      questionTitle: 'Laptop gaming vs laptop biasa untuk Graphic Design?',
      questionBody: 'Better ambil laptop gaming yang ada GPU dedicated atau laptop biasa yang ringan untuk kelas graphic design?',
      askedBy: 'Natasha Rahim',
      courseTag: 'Art-Design',
      answers: [
        {
          id: 'a6',
          answerBody: 'Untuk graphic design berat macam video editing, ambil yang ada GPU. Untuk illustration je, laptop biasa dengan skrin warna bagus dah cukup.',
          answeredBy: 'Aini Syafiqah',
          createdAt: '2026-06-02T10:00:00Z'
        }
      ],
      createdAt: '2026-06-01T13:00:00Z'
    },
    {
      id: 'q5',
      questionTitle: 'SSD 256GB cukup untuk pelajar Business?',
      questionBody: 'Laptop yang saya target cuma ada 256GB SSD. Cukup ke untuk 4 tahun belajar?',
      askedBy: 'Hafizah Noor',
      courseTag: 'Business-Humanities',
      answers: [
        {
          id: 'a7',
          answerBody: 'Untuk business course, 256GB cukup kalau rajin backup ke cloud. Document dan presentation tak makan storage sangat.',
          answeredBy: 'Tan Wei Ming',
          createdAt: '2026-06-12T14:00:00Z'
        },
        {
          id: 'a8',
          answerBody: 'Saya guna 256GB 3 tahun okay je. Cuma kena rajin delete file tak perlu dan guna Google Drive.',
          answeredBy: 'Priya Devi',
          createdAt: '2026-06-13T09:00:00Z'
        }
      ],
      createdAt: '2026-06-11T10:00:00Z'
    }
  ],

  survivalTips: [
    {
      id: 't1',
      title: 'RAM 16GB Minimum untuk CS',
      content: 'RAM 16GB adalah minimum untuk menjalankan IDE, Docker, dan virtual machine serentak. Jangan berkompromi dengan 8GB untuk kursus Sains Komputer.',
      category: 'CS',
      icon: '💻'
    },
    {
      id: 't2',
      title: 'Windows Wajib untuk Kejuruteraan',
      content: 'Pilih Windows — SolidWorks, AutoCAD, dan MATLAB versi penuh hanya disokong di Windows. macOS bukan pilihan untuk kursus kejuruteraan.',
      category: 'Engineering',
      icon: '⚙️'
    },
    {
      id: 't3',
      title: 'Skrin Warna Tepat untuk Seni Reka',
      content: 'Utamakan skrin IPS 100% sRGB — warna tepat lebih penting daripada GPU berkuasa untuk kerja graphic design dan ilustrasi digital.',
      category: 'Art-Design',
      icon: '🎨'
    },
    {
      id: 't4',
      title: 'Ringan & Tahan Lama untuk Perniagaan',
      content: 'Laptop ringan di bawah 1.5kg dengan bateri 10 jam ideal untuk kuliah sepanjang hari. Anda tak perlukan spec gaming untuk kursus business.',
      category: 'Business-Humanities',
      icon: '💼'
    },
    {
      id: 't5',
      title: 'Backup ke Cloud Setiap Hari',
      content: 'Sentiasa buat backup ke cloud — kehilangan assignment menjelang tarikh hantar sangat menyakitkan. Guna Google Drive, OneDrive, atau GitHub.',
      category: 'General',
      icon: '☁️'
    },
    {
      id: 't6',
      title: 'Labur dalam External Monitor',
      content: 'Beli external monitor 24 inci untuk productivity — pelaburan terbaik selepas laptop. Dual screen meningkatkan workflow anda 2x ganda.',
      category: 'General',
      icon: '🖥️'
    }
  ],

  // Mirrors the course_requirements table in siswaspec-api (v2, approved
  // 2026-12-03; sources in that repo's docs/course-requirements-v2.md). This
  // copy is the offline fallback and what Quick Match reads. Quick Match only
  // offers the original 4 categories; the other 4 are used by the AI advisor.
  courseRequirements: {
    'CS': { minRamGb: 16, needsDiscreteGpu: false, minStorageGb: 512, description: 'Memerlukan RAM tinggi untuk IDE, Docker, VM',
      typicalSoftware: ['VS Code', 'IntelliJ IDEA', 'Android Studio', 'Docker Desktop', 'Python'], supportedOs: ['windows', 'macos', 'linux'] },
    'Engineering': { minRamGb: 16, needsDiscreteGpu: true, minStorageGb: 512, description: 'GPU diskrit diperlukan untuk CAD/simulation',
      typicalSoftware: ['SOLIDWORKS', 'AutoCAD', 'MATLAB', 'ANSYS Student'], supportedOs: ['windows'] },
    'Architecture': { minRamGb: 16, needsDiscreteGpu: true, minStorageGb: 512, description: 'Revit dan AutoCAD hanya untuk Windows; GPU diskrit dengan 4GB VRAM untuk model 3D',
      typicalSoftware: ['Revit', 'AutoCAD', 'SketchUp', 'Enscape/Lumion'], supportedOs: ['windows'] },
    'Art-Design': { minRamGb: 16, needsDiscreteGpu: false, minStorageGb: 512, description: 'RAM 16GB dan skrin warna tepat untuk kerja kreatif; grafik terbina atau Apple silicon mencukupi',
      typicalSoftware: ['Photoshop', 'Illustrator', 'InDesign', 'Figma'], supportedOs: ['windows', 'macos'] },
    'Multimedia-Film': { minRamGb: 16, needsDiscreteGpu: true, minStorageGb: 1024, description: 'Suntingan video dan 3D: GPU 4GB+ (atau Apple silicon) dan storan besar untuk projek video',
      typicalSoftware: ['Premiere Pro', 'After Effects', 'DaVinci Resolve', 'Blender'], supportedOs: ['windows', 'macos'] },
    'Health-Medicine': { minRamGb: 8, needsDiscreteGpu: false, minStorageGb: 256, description: 'Laptop ringan untuk nota, kuliah video dan aplikasi anatomi; semak perisian peperiksaan fakulti',
      typicalSoftware: ['Microsoft 365', 'University LMS', 'Complete Anatomy', 'Online exam software'], supportedOs: ['windows', 'macos'] },
    'Data-Science-AI': { minRamGb: 16, needsDiscreteGpu: false, minStorageGb: 512, description: 'RAM 16GB untuk data besar; latihan model berat biasanya di Google Colab. Power BI hanya Windows',
      typicalSoftware: ['Python/Jupyter', 'RStudio', 'SPSS', 'Tableau', 'Power BI Desktop'], supportedOs: ['windows', 'macos', 'linux'] },
    'Business-Humanities': { minRamGb: 8, needsDiscreteGpu: false, minStorageGb: 256, description: 'Laptop ringan dengan bateri tahan lama mencukupi',
      typicalSoftware: ['Microsoft 365', 'SPSS', 'Zoom/Teams'], supportedOs: ['windows', 'macos'] }
  }
};
