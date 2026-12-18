import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { SIMME_COURSE_OFFERINGS } from './simme-courses';

const prisma = new PrismaClient();

async function main() {
  console.log('Cleaning any previously seeded sample courses, uploads, and demo student accounts...');

  // Remove dummy accounts if they exist from earlier test seed
  await prisma.user.deleteMany({
    where: {
      email: {
        in: ['classrep.csc@futa.edu.ng', 'student.csc@futa.edu.ng'],
      },
    },
  });

  // Remove any previously seeded placeholder courses (courses will be seeded once supplied or added via Admin dashboard)
  await prisma.course.deleteMany({});

  console.log('Seeding official FUTA Schools & Departments from FUTA_Academic_Structure.pdf...');

  // 1. Seed Official FUTA Schools (top-level selections as specified in FUTA_Academic_Structure.pdf)
  // Note: SEET has been split into SIMME and SESE.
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
    { code: 'SIMME', name: 'School of Infrastructure, Mineral and Manufacturing Engineering (SIMME)' },
    { code: 'SESE', name: 'School of Electrical Systems Engineering (SESE)' },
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

  // Remove any old school codes not in official FUTA_Academic_Structure.pdf
  await prisma.school.deleteMany({
    where: {
      code: {
        notIn: schoolsData.map((s) => s.code),
      },
    },
  });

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

    // 11. School of Infrastructure, Mineral and Manufacturing Engineering (SIMME)
    { schoolCode: 'SIMME', code: 'AGE', name: 'Agricultural Engineering' },
    { schoolCode: 'SIMME', code: 'CEE', name: 'Chemical Engineering' },
    { schoolCode: 'SIMME', code: 'CVE', name: 'Civil Engineering' },
    { schoolCode: 'SIMME', code: 'IPE', name: 'Industrial and Production Engineering' },
    { schoolCode: 'SIMME', code: 'MEE', name: 'Mechanical Engineering' },
    { schoolCode: 'SIMME', code: 'MME', name: 'Metallurgical and Materials Engineering' },
    { schoolCode: 'SIMME', code: 'MNE', name: 'Mining Engineering' },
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

  // Remove any old department codes not in official structure
  await prisma.department.deleteMany({
    where: {
      code: {
        notIn: departmentsData.map((d) => d.code),
      },
    },
  });

  // 2b. Seed SIMME Course Catalog & DepartmentCourse Offerings
  const coursePrefixOwner: Record<string, string> = {
    AGE: 'AGE',
    CEE: 'CEE',
    CVE: 'CVE',
    IPE: 'IPE',
    MEE: 'MEE',
    MME: 'MME',
    MNE: 'MNE',
    CHE: 'CHE',
    CSC: 'CSC',
    CSP: 'CSP',
    MTS: 'MTS',
    AGY: 'AGY',
    AGP: 'AGP',
    APH: 'APH',
    AEC: 'AEC',
    EMT: 'EMT',
    PMT: 'PMT',
    // Fallbacks for service courses whose home department is not yet seeded (e.g. GNS, EEE, ENT)
    GNS: 'MEE',
    EEE: 'MEE',
    ENT: 'IPE',
  };

  const courseMap: Record<string, string> = {};
  const normalizeCode = (raw: string) => raw.trim().toUpperCase().replace(/\s+/g, ' ');

  for (const offering of SIMME_COURSE_OFFERINGS) {
    const code = normalizeCode(offering.code);
    if (!courseMap[code]) {
      const prefix = code.split(' ')[0];
      const preferredOwnerCode = coursePrefixOwner[prefix];
      const ownerDeptId =
        (preferredOwnerCode && deptMap[preferredOwnerCode]) || deptMap[offering.departmentCode];

      const course = await prisma.course.upsert({
        where: { code },
        update: {
          name: offering.title,
          level: offering.level,
          semester: offering.semester,
          creditUnits: offering.creditUnits,
          departmentId: ownerDeptId,
        },
        create: {
          code,
          name: offering.title,
          level: offering.level,
          semester: offering.semester,
          creditUnits: offering.creditUnits,
          departmentId: ownerDeptId,
        },
      });
      courseMap[code] = course.id;
    }

    const offeringDeptId = deptMap[offering.departmentCode];
    await prisma.departmentCourse.upsert({
      where: {
        departmentId_courseId_semester: {
          departmentId: offeringDeptId,
          courseId: courseMap[code],
          semester: offering.semester,
        },
      },
      update: {
        courseTitle: offering.title,
        level: offering.level,
        creditUnits: offering.creditUnits,
      },
      create: {
        departmentId: offeringDeptId,
        courseId: courseMap[code],
        courseTitle: offering.title,
        level: offering.level,
        semester: offering.semester,
        creditUnits: offering.creditUnits,
      },
    });
  }

  // 3. Seed Only the Platform Administrator Account (as specified in PRD Section 5 & 7.2)
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@futa.edu.ng';
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@Futa2026!';
  const adminPasswordHash = await bcrypt.hash(adminPassword, 10);

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      role: Role.ADMIN,
      isVerified: true,
    },
    create: {
      name: 'FUTA Platform Administrator',
      email: adminEmail,
      passwordHash: adminPasswordHash,
      role: Role.ADMIN,
      isVerified: true,
    },
  });

  console.log(
    `Seed completed: ${schoolsData.length} Official FUTA Schools, ${departmentsData.length} Official Departments, ${Object.keys(courseMap).length} unique Courses (${SIMME_COURSE_OFFERINGS.length} SIMME department offerings). Admin seeded: ${admin.email}`,
  );
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
