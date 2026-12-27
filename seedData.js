// Built-in content that is ours, not visitors': the Dashboard survival tips and
// the course requirements fallback. Reviews and Q&A come only from the API
// (docs/specs/real-data-only.md); the old samples live in tests/fixtures/api/.
const SEED_DATA = {
  survivalTips: [
    {
      id: 't1',
      question: 'RAM berapa untuk Sains Komputer?',
      title: '16GB, minimum',
      content: 'IDE, Docker dan virtual machine berjalan serentak, jadi 8GB cepat penuh. Kalau bajet ketat, pilih laptop yang RAM boleh ditambah.',
      category: 'CS',
      icon: 'laptop'
    },
    {
      id: 't2',
      question: 'Mac ok untuk kejuruteraan?',
      title: 'Windows lebih selamat',
      content: 'SolidWorks hanya disokong di Windows. MATLAB dan AutoCAD ada versi Mac, tetapi AutoCAD Mac kurang beberapa ciri. Tanya fakulti anda dahulu.',
      category: 'Engineering',
      icon: 'wrench'
    },
    {
      id: 't3',
      question: 'Skrin macam mana untuk seni reka?',
      title: 'IPS, 100% sRGB',
      content: 'Untuk reka grafik dan ilustrasi digital, warna yang tepat lebih penting daripada GPU yang berkuasa.',
      category: 'Art-Design',
      icon: 'palette'
    },
    {
      id: 't4',
      question: 'Perlu laptop gaming untuk business?',
      title: 'Tak perlu',
      content: 'Cari yang ringan, bawah 1.5kg, dengan bateri sekitar 10 jam supaya tahan kuliah sepanjang hari.',
      category: 'Business-Humanities',
      icon: 'briefcase'
    },
    {
      id: 't5',
      question: 'Macam mana elak assignment hilang?',
      title: 'Backup ke cloud setiap hari',
      content: 'Guna Google Drive, OneDrive atau GitHub. Kalau laptop rosak malam sebelum hantar, fail anda masih ada.',
      category: 'General',
      icon: 'cloud'
    },
    {
      id: 't6',
      question: 'Perlu beli monitor lain?',
      title: 'Tak wajib, tapi membantu',
      content: 'Monitor 24 inci senang bila buka banyak tetingkap, contohnya menulis sambil baca nota. Beli laptop yang betul dahulu.',
      category: 'General',
      icon: 'monitor'
    }
  ],

  // Mirrors the course_requirements table in siswaspec-api (v2, approved
  // 2026-12-03; sources in that repo's docs/course-requirements-v2.md). This
  // copy is the offline fallback and what Quick Match reads for minimum specs
  // and the typical-software hints on its category cards.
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
