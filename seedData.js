// Built-in content that is ours, not visitors': the Dashboard survival tips and
// the course requirements fallback. Reviews and Q&A come only from the API
// (docs/specs/real-data-only.md); the old samples live in tests/fixtures/api/.
const SEED_DATA = {
  survivalTips: [
    {
      id: 't1',
      title: 'RAM 16GB Minimum untuk CS',
      content: 'RAM 16GB adalah minimum untuk menjalankan IDE, Docker, dan virtual machine serentak. Jangan berkompromi dengan 8GB untuk kursus Sains Komputer.',
      category: 'CS',
      icon: 'laptop'
    },
    {
      id: 't2',
      title: 'Windows Wajib untuk Kejuruteraan',
      content: 'Pilih Windows — SolidWorks, AutoCAD, dan MATLAB versi penuh hanya disokong di Windows. macOS bukan pilihan untuk kursus kejuruteraan.',
      category: 'Engineering',
      icon: 'wrench'
    },
    {
      id: 't3',
      title: 'Skrin Warna Tepat untuk Seni Reka',
      content: 'Utamakan skrin IPS 100% sRGB — warna tepat lebih penting daripada GPU berkuasa untuk kerja graphic design dan ilustrasi digital.',
      category: 'Art-Design',
      icon: 'palette'
    },
    {
      id: 't4',
      title: 'Ringan & Tahan Lama untuk Perniagaan',
      content: 'Laptop ringan di bawah 1.5kg dengan bateri 10 jam ideal untuk kuliah sepanjang hari. Anda tak perlukan spec gaming untuk kursus business.',
      category: 'Business-Humanities',
      icon: 'briefcase'
    },
    {
      id: 't5',
      title: 'Backup ke Cloud Setiap Hari',
      content: 'Sentiasa buat backup ke cloud — kehilangan assignment menjelang tarikh hantar sangat menyakitkan. Guna Google Drive, OneDrive, atau GitHub.',
      category: 'General',
      icon: 'cloud'
    },
    {
      id: 't6',
      title: 'Labur dalam External Monitor',
      content: 'Beli external monitor 24 inci untuk productivity — pelaburan terbaik selepas laptop. Dual screen meningkatkan workflow anda 2x ganda.',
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
