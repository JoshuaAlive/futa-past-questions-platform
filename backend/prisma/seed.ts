import { PrismaClient, Role, Semester, UploadType, UploadStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding official FUTA Academic Structure from FUTA_Academic_Structure.pdf...');

  // 1. Seed Official FUTA Schools (top-level selections as specified in FUTA_Academic_Structure.pdf)
  const schoolsData = [
    { code: 'SAAT', name: 'School of Agriculture & Agricultural Technology (SAAT)' },
    { code: 'SOC', name: 'School of Computing (SOC)' },
    { code: 'SEMS', name: 'School of Earth and Mineral Sciences (SEMS)' },
    { code: 'SET', name: 'School of Environmental Technology (SET)' },
    { code: 'SLIT', name: 'School of Logistics and Innovation Technology (SLIT)' },
    { code: 'SPS', name: 'School of Physical Sciences (SPS)' },
    { code: 'SLS', name: 'School of Life Sciences (SLS)' },
    { code: 'SBMS', name: 'School of Basic Medical Sciences (SBMS)' },
    { code: 'SBCS', name: 'School of Basic Clinical Sciences (SBCS)' },
    { code: 'SCS', name: 'School of Clinical Sciences (SCS)' },
    { code: 'SEET', name: 'School of Engineering & Engineering Technology (SEET)' },
  ];

  const schoolMap: Record<string, string> = {};
  for (const s of schoolsData) {
    const school = await prisma.school.upsert({
      where: { code: s.code },
      update: { name: s.name },
      create: s,
    });
    schoolMap[s.code] = school.id;
  }

  // 2. Seed Official FUTA Departments from FUTA_Academic_Structure.pdf
  const departmentsData = [
    // 1. School of Agriculture & Agricultural Technology (SAAT)
    { schoolCode: 'SAAT', code: 'ARE', name: 'Agricultural & Resource Economics' },
    { schoolCode: 'SAAT', code: 'AEC', name: 'Agricultural Extension & Comm. Tech.' },
    { schoolCode: 'SAAT', code: 'APH', name: 'Animal Production and Health' },
    { schoolCode: 'SAAT', code: 'CSP', name: 'Crop, Soil & Pest Management' },
    { schoolCode: 'SAAT', code: 'EWM', name: 'Ecotourism & Wildlife Management' },
    { schoolCode: 'SAAT', code: 'FAT', name: 'Fisheries & Aquaculture' },
    { schoolCode: 'SAAT', code: 'FST', name: 'Food Science & Technology' },
    { schoolCode: 'SAAT', code: 'FWT', name: 'Forestry & Wood Technology' },
    { schoolCode: 'SAAT', code: 'NTD', name: 'Nutrition and Dietetics' },

    // 2. School of Computing (SOC)
    { schoolCode: 'SOC', code: 'CSC', name: 'Computer Science' },
    { schoolCode: 'SOC', code: 'IFT', name: 'Information Technology' },
    { schoolCode: 'SOC', code: 'CYS', name: 'Cybersecurity' },
    { schoolCode: 'SOC', code: 'IFS', name: 'Information Systems' },
    { schoolCode: 'SOC', code: 'DSC', name: 'Data Science' },
    { schoolCode: 'SOC', code: 'SEN', name: 'Software Engineering' },

    // 3. School of Earth and Mineral Sciences (SEMS)
    { schoolCode: 'SEMS', code: 'AGP', name: 'Applied Geophysics' },
    { schoolCode: 'SEMS', code: 'AGY', name: 'Applied Geology' },
    { schoolCode: 'SEMS', code: 'MET', name: 'Meteorology' },
    { schoolCode: 'SEMS', code: 'MST', name: 'Marine Science & Technology' },
    { schoolCode: 'SEMS', code: 'RSG', name: 'Remote Sensing & GIS' },

    // 4. School of Environmental Technology (SET)
    { schoolCode: 'SET', code: 'ARC', name: 'Architecture' },
    { schoolCode: 'SET', code: 'BDG', name: 'Building' },
    { schoolCode: 'SET', code: 'ESM', name: 'Estate Management' },
    { schoolCode: 'SET', code: 'IDD', name: 'Industrial Design' },
    { schoolCode: 'SET', code: 'QSV', name: 'Quantity Surveying' },
    { schoolCode: 'SET', code: 'SVG', name: 'Surveying & GeoInformatics' },
    { schoolCode: 'SET', code: 'URP', name: 'Urban & Regional Planning' },

    // 5. School of Logistics and Innovation Technology (SLIT)
    { schoolCode: 'SLIT', code: 'EMT', name: 'Entrepreneurship Management Technology' },
    { schoolCode: 'SLIT', code: 'PMT', name: 'Project Management Technology' },
    { schoolCode: 'SLIT', code: 'BIT', name: 'Business Information Technology' },
    { schoolCode: 'SLIT', code: 'LTT', name: 'Logistics and Transport Technology' },
    { schoolCode: 'SLIT', code: 'SIM', name: 'Securities and Investment Management Technology' },

    // 6. School of Physical Sciences (SPS)
    { schoolCode: 'SPS', code: 'CHE', name: 'Chemistry' },
    { schoolCode: 'SPS', code: 'MTS', name: 'Mathematics' },
    { schoolCode: 'SPS', code: 'PHY', name: 'Physics' },
    { schoolCode: 'SPS', code: 'STA', name: 'Statistics' },

    // 7. School of Life Sciences (SLS)
    { schoolCode: 'SLS', code: 'BIO', name: 'Biology' },
    { schoolCode: 'SLS', code: 'BCH', name: 'Biochemistry' },
    { schoolCode: 'SLS', code: 'MCB', name: 'Microbiology' },
    { schoolCode: 'SLS', code: 'PLB', name: 'Plant Biology' },
    { schoolCode: 'SLS', code: 'AEB', name: 'Animal and Environmental Biology' },
    { schoolCode: 'SLS', code: 'BTH', name: 'Biotechnology' },

    // 8. School of Basic Medical Sciences (SBMS)
    { schoolCode: 'SBMS', code: 'ANA', name: 'Anatomy' },
    { schoolCode: 'SBMS', code: 'BMT', name: 'Biomedical Technology' },
    { schoolCode: 'SBMS', code: 'MLS', name: 'Medical Laboratory Science' },
    { schoolCode: 'SBMS', code: 'PIO', name: 'Physiology' },
    { schoolCode: 'SBMS', code: 'MDS', name: 'Medicine and Surgery (Pre-Clinicals)' },
    { schoolCode: 'SBMS', code: 'PUH', name: 'Public Health' },
  ];

  const deptMap: Record<string, string> = {};
  for (const d of departmentsData) {
    const dept = await prisma.department.upsert({
      where: { code: d.code },
      update: { name: d.name, schoolId: schoolMap[d.schoolCode] },
      create: {
        code: d.code,
        name: d.name,
        schoolId: schoolMap[d.schoolCode],
      },
    });
    deptMap[d.code] = dept.id;
  }

  // 3. Seed Representative Courses (200 to 500 level; ready to be expanded with full departmental course lists)
  const coursesData = [
    // Computer Science (CSC)
    { dept: 'CSC', code: 'CSC 201', name: 'Computer Programming I (Python & C)', level: 200, semester: Semester.FIRST, creditUnits: 3 },
    { dept: 'CSC', code: 'CSC 203', name: 'Discrete Structures', level: 200, semester: Semester.FIRST, creditUnits: 3 },
    { dept: 'CSC', code: 'CSC 202', name: 'Computer Programming II (OOP)', level: 200, semester: Semester.SECOND, creditUnits: 3 },
    { dept: 'CSC', code: 'CSC 301', name: 'Structured Programming & Algorithms', level: 300, semester: Semester.FIRST, creditUnits: 3 },
    { dept: 'CSC', code: 'CSC 305', name: 'Operating Systems I', level: 300, semester: Semester.FIRST, creditUnits: 3 },
    { dept: 'CSC', code: 'CSC 307', name: 'Database Design and Management I', level: 300, semester: Semester.FIRST, creditUnits: 3 },
    { dept: 'CSC', code: 'CSC 401', name: 'Organization of Programming Languages', level: 400, semester: Semester.FIRST, creditUnits: 3 },
    { dept: 'CSC', code: 'CSC 501', name: 'Artificial Intelligence & Expert Systems', level: 500, semester: Semester.FIRST, creditUnits: 3 },

    // Software Engineering (SEN)
    { dept: 'SEN', code: 'SEN 201', name: 'Introduction to Software Engineering', level: 200, semester: Semester.FIRST, creditUnits: 3 },
    { dept: 'SEN', code: 'SEN 301', name: 'Software Requirements Engineering', level: 300, semester: Semester.FIRST, creditUnits: 3 },
    { dept: 'SEN', code: 'SEN 401', name: 'Software Architecture and Design', level: 400, semester: Semester.FIRST, creditUnits: 3 },

    // Cybersecurity (CYS)
    { dept: 'CYS', code: 'CYS 201', name: 'Fundamentals of Cybersecurity', level: 200, semester: Semester.FIRST, creditUnits: 3 },
    { dept: 'CYS', code: 'CYS 301', name: 'Cryptography and Network Security', level: 300, semester: Semester.FIRST, creditUnits: 3 },

    // Data Science (DSC)
    { dept: 'DSC', code: 'DSC 201', name: 'Introduction to Data Science & Analytics', level: 200, semester: Semester.FIRST, creditUnits: 3 },
    { dept: 'DSC', code: 'DSC 301', name: 'Statistical Machine Learning', level: 300, semester: Semester.FIRST, creditUnits: 3 },

    // Information Technology (IFT) & Information Systems (IFS)
    { dept: 'IFT', code: 'IFT 201', name: 'Web Technologies & System Administration', level: 200, semester: Semester.FIRST, creditUnits: 3 },
    { dept: 'IFS', code: 'IFS 201', name: 'Enterprise Information Systems', level: 200, semester: Semester.FIRST, creditUnits: 3 },

    // Mathematics (MTS) & Statistics (STA)
    { dept: 'MTS', code: 'MTS 201', name: 'Mathematical Methods I', level: 200, semester: Semester.FIRST, creditUnits: 3 },
    { dept: 'MTS', code: 'MTS 202', name: 'Numerical Analysis I', level: 200, semester: Semester.SECOND, creditUnits: 3 },
    { dept: 'STA', code: 'STA 201', name: 'Probability Distribution & Inference I', level: 200, semester: Semester.FIRST, creditUnits: 3 },

    // Applied Geophysics (AGP) & Architecture (ARC)
    { dept: 'AGP', code: 'AGP 201', name: 'Introduction to Geophysical Methods', level: 200, semester: Semester.FIRST, creditUnits: 3 },
    { dept: 'ARC', code: 'ARC 201', name: 'Architectural Design Studio I', level: 200, semester: Semester.FIRST, creditUnits: 4 },

    // Project Management Technology (PMT) & Biochemistry (BCH) & Anatomy (ANA)
    { dept: 'PMT', code: 'PMT 201', name: 'Principles of Project Management', level: 200, semester: Semester.FIRST, creditUnits: 3 },
    { dept: 'BCH', code: 'BCH 201', name: 'General Biochemistry I', level: 200, semester: Semester.FIRST, creditUnits: 3 },
    { dept: 'ANA', code: 'ANA 201', name: 'Gross Anatomy of Upper & Lower Limbs', level: 200, semester: Semester.FIRST, creditUnits: 3 },
    { dept: 'FST', code: 'FST 201', name: 'Introduction to Food Science & Technology', level: 200, semester: Semester.FIRST, creditUnits: 3 },
  ];

  const courseMap: Record<string, string> = {};
  for (const c of coursesData) {
    const course = await prisma.course.upsert({
      where: { code: c.code },
      update: {
        name: c.name,
        level: c.level,
        semester: c.semester,
        creditUnits: c.creditUnits,
        departmentId: deptMap[c.dept],
      },
      create: {
        code: c.code,
        name: c.name,
        level: c.level,
        semester: c.semester,
        creditUnits: c.creditUnits,
        departmentId: deptMap[c.dept],
      },
    });
    courseMap[c.code] = course.id;
  }

  // 4. Seed Admin, Class Rep, and Student accounts
  const adminPasswordHash = await bcrypt.hash('Admin@Futa2026!', 10);
  const studentPasswordHash = await bcrypt.hash('Student@Futa2026!', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@futa.edu.ng' },
    update: {},
    create: {
      name: 'FUTA Platform Administrator',
      email: 'admin@futa.edu.ng',
      passwordHash: adminPasswordHash,
      role: Role.ADMIN,
      isVerified: true,
    },
  });

  const classRep = await prisma.user.upsert({
    where: { email: 'classrep.csc@futa.edu.ng' },
    update: {},
    create: {
      name: 'Adebayo Oluwaseun (CSC 300L Rep)',
      email: 'classrep.csc@futa.edu.ng',
      passwordHash: studentPasswordHash,
      matricNumber: 'CSC/21/0412',
      schoolId: schoolMap['SOC'],
      departmentId: deptMap['CSC'],
      level: 300,
      role: Role.CLASS_REP,
      isVerified: true,
    },
  });

  const student = await prisma.user.upsert({
    where: { email: 'student.csc@futa.edu.ng' },
    update: {},
    create: {
      name: 'Chidinma Okafor',
      email: 'student.csc@futa.edu.ng',
      passwordHash: studentPasswordHash,
      matricNumber: 'CSC/22/0891',
      schoolId: schoolMap['SOC'],
      departmentId: deptMap['CSC'],
      level: 200,
      role: Role.STUDENT,
      isVerified: true,
    },
  });

  // 5. Seed Sample Uploads
  const sampleUploads = [
    {
      courseCode: 'CSC 301',
      type: UploadType.PAST_QUESTION,
      session: '2023/2024',
      semester: Semester.FIRST,
      title: 'CSC 301 First Semester Exam Past Question (2023/2024)',
      fileUrl: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
      fileHash: crypto.createHash('sha256').update('sample-csc301-pq-2023-2024').digest('hex'),
      fileSize: 425984,
      mimeType: 'application/pdf',
      downloads: 184,
      views: 310,
    },
    {
      courseCode: 'CSC 301',
      type: UploadType.TEST_QUESTION,
      session: '2023/2024',
      semester: Semester.FIRST,
      testNumber: 1,
      title: 'CSC 301 Mid-Semester Test 1 (Dr. O. A. Thompson)',
      fileUrl: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
      fileHash: crypto.createHash('sha256').update('sample-csc301-test1-2023-2024').digest('hex'),
      fileSize: 215040,
      mimeType: 'application/pdf',
      downloads: 142,
      views: 230,
    },
    {
      courseCode: 'CSC 301',
      type: UploadType.COURSE_MATERIAL,
      session: '2023/2024',
      semester: Semester.FIRST,
      title: 'Complete Lecture Notes: Divide & Conquer, Dynamic Programming & Graph Algorithms',
      fileUrl: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
      fileHash: crypto.createHash('sha256').update('sample-csc301-material-2023-2024').digest('hex'),
      fileSize: 1845200,
      mimeType: 'application/pdf',
      downloads: 328,
      views: 520,
    },
    {
      courseCode: 'CSC 201',
      type: UploadType.PAST_QUESTION,
      session: '2023/2024',
      semester: Semester.FIRST,
      title: 'CSC 201 CBT & Written Exam Past Questions (2023/2024)',
      fileUrl: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
      fileHash: crypto.createHash('sha256').update('sample-csc201-pq-2023-2024').digest('hex'),
      fileSize: 512000,
      mimeType: 'application/pdf',
      downloads: 410,
      views: 690,
    },
    {
      courseCode: 'MTS 201',
      type: UploadType.PAST_QUESTION,
      session: '2023/2024',
      semester: Semester.FIRST,
      title: 'MTS 201 Mathematical Methods I Exam Paper & Solutions (2023/2024)',
      fileUrl: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
      fileHash: crypto.createHash('sha256').update('sample-mts201-pq-2023-2024').digest('hex'),
      fileSize: 734000,
      mimeType: 'application/pdf',
      downloads: 620,
      views: 980,
    },
  ];

  for (const item of sampleUploads) {
    await prisma.upload.upsert({
      where: { fileHash: item.fileHash },
      update: {},
      create: {
        courseId: courseMap[item.courseCode],
        uploaderId: classRep.id,
        type: item.type,
        session: item.session,
        semester: item.semester,
        title: item.title,
        testNumber: item.testNumber,
        fileUrl: item.fileUrl,
        fileHash: item.fileHash,
        fileSize: item.fileSize,
        mimeType: item.mimeType,
        downloads: item.downloads,
        views: item.views,
        uploaderIp: '127.0.0.1',
        status: UploadStatus.ACTIVE,
      },
    });
  }

  console.log(
    `Seed completed: ${schoolsData.length} Schools, ${departmentsData.length} Departments, ${coursesData.length} Courses.`,
  );
  console.log({
    adminEmail: admin.email,
    classRepEmail: classRep.email,
    studentEmail: student.email,
  });
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
