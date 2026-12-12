import { UserProfile } from '../types';

// Dev-only demo accounts. Only referenced behind APP_CONFIG.ALLOW_DEV_QUICK_LOGIN or by the mock provider.
export interface StoredAccount {
  profile: UserProfile;
  password: string;
}

export const SEEDED_ACCOUNTS: StoredAccount[] = [
  {
    password: 'student123',
    profile: {
      uid: 'uid-stu-9921',
      email: 'raghu@college.edu',
      name: 'Raghu',
      studentId: 'STU-9921',
      department: 'Computer Science & Eng',
      role: 'student',
      createdAt: '2026-09-01T09:00:00.000Z'
    }
  },
  {
    password: 'student123',
    profile: {
      uid: 'uid-stu-9922',
      email: 'ananya@college.edu',
      name: 'Ananya Sharma',
      studentId: 'STU-9922',
      department: 'Electronics & Comm',
      role: 'student',
      createdAt: '2026-09-05T10:30:00.000Z'
    }
  },
  {
    password: 'admin123',
    profile: {
      uid: 'uid-adm-0001',
      email: 'librarian@college.edu',
      name: 'Dr. Rao (Head Librarian)',
      studentId: 'STAFF-001',
      department: 'Central Library',
      role: 'admin',
      createdAt: '2026-08-15T08:00:00.000Z'
    }
  }
];
