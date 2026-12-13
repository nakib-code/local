import { DataSource } from 'typeorm';
import { User, UserRole } from '../users/user.entity';
import { Doctor } from '../doctors/doctor.entity';
import { Availability } from '../doctors/availability.entity';
import { Review } from '../reviews/review.entity';
import { Appointment } from '../appointments/appointment.entity';
import { DoctorTimeOff } from '../time-off/doctor-time-off.entity';
import { Clinic } from '../clinics/clinic.entity';
import { DoctorsService } from '../doctors/doctors.service';
import { DoctorsController } from '../doctors/doctors.controller';
import * as bcrypt from 'bcrypt';

const ds = new DataSource({
  type: 'postgres',
  host: 'localhost',
  port: 5432,
  username: 'postgres',
  password: 'jisan@@',
  database: 'gobaadi_local',
  entities: [
    User,
    Doctor,
    Availability,
    Review,
    Appointment,
    DoctorTimeOff,
    Clinic,
  ],
  synchronize: true,
});

async function main() {
  console.log('Connecting to database...');
  await ds.initialize();
  console.log('Database connected.');

  const userRepo = ds.getRepository(User);
  const doctorRepo = ds.getRepository(Doctor);
  const availRepo = ds.getRepository(Availability);
  const reviewRepo = ds.getRepository(Review);
  const aptRepo = ds.getRepository(Appointment);
  const timeOffRepo = ds.getRepository(DoctorTimeOff);

  const mockMeili: any = { search: () => Promise.resolve(null) };
  const mockS3: any = {
    uploadFile: () => Promise.resolve({ url: 'https://mock.s3/test.jpg' }),
  };

  const doctorsService = new DoctorsService(
    doctorRepo,
    availRepo,
    userRepo,
    reviewRepo,
    mockMeili,
    mockS3,
  );

  const doctorsController = new DoctorsController(
    doctorsService,
    aptRepo,
    timeOffRepo,
  );

  console.log('\n--- SETUP TEST DOCTORS ---');
  const passwordHash = await bcrypt.hash('Aa!12345678', 10);

  let userA = await userRepo.findOneBy({ id: 7 });
  if (!userA) {
    userA = await userRepo.save({
      id: 7,
      email: 'Jannatuf2838@gmail.com',
      name: 'Dr. Jannatuf Initial',
      role: UserRole.DOCTOR,
      verified: true,
      password: passwordHash,
    });
  }

  let userB = await userRepo.findOneBy({ id: 19 });
  if (!userB) {
    userB = await userRepo.save({
      id: 19,
      email: 'mdjisan89714@gmail.com',
      name: 'Dr. Jisan Initial',
      role: UserRole.DOCTOR,
      verified: true,
      password: passwordHash,
    });
  }

  console.log('User A:', {
    id: userA.id,
    email: userA.email,
    name: userA.name,
  });
  console.log('User B:', {
    id: userB.id,
    email: userB.email,
    name: userB.name,
  });

  // TEST 1: Auto-Provisioning & Separate Profile Retrieval
  console.log(
    '\n--- TEST 1: Auto-Provisioning & Separate Profile Retrieval ---',
  );
  const profileA = await doctorsController.getMyDoctorProfile({
    sub: userA.id,
    role: UserRole.DOCTOR,
  });
  const profileB = await doctorsController.getMyDoctorProfile({
    sub: userB.id,
    role: UserRole.DOCTOR,
  });

  console.log('Profile A created:', {
    id: profileA.id,
    userId: profileA.userId,
    name: profileA.name,
  });
  console.log('Profile B created:', {
    id: profileB.id,
    userId: profileB.userId,
    name: profileB.name,
  });

  if (profileA.id === profileB.id) {
    throw new Error('FAIL: Profile A and Profile B have the same ID!');
  }
  if (profileA.userId !== userA.id || profileB.userId !== userB.id) {
    throw new Error('FAIL: Profile userId does not match user account ID!');
  }
  console.log(
    'PASS: Doctor profiles auto-provisioned independently with unique IDs.',
  );

  // TEST 2: Updating Account A Must Only Update Account A
  console.log('\n--- TEST 2: Update Account A ---');
  const updatedA = await doctorsController.updateMyProfile(
    { sub: userA.id, role: UserRole.DOCTOR },
    {
      name: 'Dr. Alpha Verified',
      specialty: 'Veterinary Surgeon',
      bio: 'Bio of Dr. Alpha',
      experience: '10 Years',
      location: 'Dhaka North',
    },
  );
  console.log('Updated Profile A:', {
    id: updatedA.id,
    userId: updatedA.userId,
    name: updatedA.name,
    specialty: updatedA.specialty,
    bio: updatedA.bio,
  });

  // Now fetch Profile B and verify it has NOT changed!
  const verifyB = await doctorsController.getMyDoctorProfile({
    sub: userB.id,
    role: UserRole.DOCTOR,
  });
  console.log('Profile B after A updated:', {
    id: verifyB.id,
    userId: verifyB.userId,
    name: verifyB.name,
    specialty: verifyB.specialty,
    bio: verifyB.bio,
  });

  if (
    verifyB.name === 'Dr. Alpha Verified' ||
    verifyB.specialty === 'Veterinary Surgeon' ||
    verifyB.bio === 'Bio of Dr. Alpha'
  ) {
    throw new Error('FAIL: Account A update leaked into Account B!');
  }
  console.log('PASS: Account A update had zero effect on Account B.');

  // TEST 3: Updating Account B Must Only Update Account B
  console.log('\n--- TEST 3: Update Account B ---');
  const updatedB = await doctorsController.updateMyProfile(
    { sub: userB.id, role: UserRole.DOCTOR },
    {
      name: 'Dr. Beta Nutritionist',
      specialty: 'Animal Nutritionist',
      bio: 'Bio of Dr. Beta',
      experience: '5 Years',
      location: 'Chittagong South',
    },
  );
  console.log('Updated Profile B:', {
    id: updatedB.id,
    userId: updatedB.userId,
    name: updatedB.name,
    specialty: updatedB.specialty,
    bio: updatedB.bio,
  });

  // Now fetch Profile A and verify it still has its own data!
  const verifyA = await doctorsController.getMyDoctorProfile({
    sub: userA.id,
    role: UserRole.DOCTOR,
  });
  console.log('Profile A after B updated:', {
    id: verifyA.id,
    userId: verifyA.userId,
    name: verifyA.name,
    specialty: verifyA.specialty,
    bio: verifyA.bio,
  });

  if (
    verifyA.name !== 'Dr. Alpha Verified' ||
    verifyA.specialty !== 'Veterinary Surgeon' ||
    verifyA.bio !== 'Bio of Dr. Alpha'
  ) {
    throw new Error('FAIL: Account B update corrupted Account A!');
  }
  console.log('PASS: Account B update had zero effect on Account A.');

  // TEST 4: Direct Database Isolation Verification
  console.log('\n--- TEST 4: Database Row-Level Isolation ---');
  const dbDocA = await doctorRepo.findOneBy({ userId: userA.id });
  const dbDocB = await doctorRepo.findOneBy({ userId: userB.id });
  const dbUserA = await userRepo.findOneBy({ id: userA.id });
  const dbUserB = await userRepo.findOneBy({ id: userB.id });

  console.log('DB Doctor A:', {
    id: dbDocA?.id,
    userId: dbDocA?.userId,
    name: dbDocA?.name,
  });
  console.log('DB Doctor B:', {
    id: dbDocB?.id,
    userId: dbDocB?.userId,
    name: dbDocB?.name,
  });
  console.log('DB User A name:', dbUserA?.name);
  console.log('DB User B name:', dbUserB?.name);

  if (!dbDocA || !dbDocB || dbDocA.id === dbDocB.id) {
    throw new Error(
      'FAIL: Database does not contain distinct records for both doctors!',
    );
  }
  if (
    dbUserA?.name !== 'Dr. Alpha Verified' ||
    dbUserB?.name !== 'Dr. Beta Nutritionist'
  ) {
    throw new Error(
      'FAIL: User-level names out of sync or cross-contaminated!',
    );
  }
  console.log(
    'PASS: Database records are completely isolated and independent.',
  );

  // TEST 5: Unique Constraint Verification on userId
  console.log('\n--- TEST 5: Unique Constraint on Doctor.userId ---');
  try {
    const duplicateDoc = doctorRepo.create({
      userId: userA.id, // Attempting duplicate for User A
      name: 'Duplicate Doctor',
      specialty: 'Fake',
      experience: '0 Years',
      avatar: '',
      bio: '',
    });
    await doctorRepo.save(duplicateDoc);
    throw new Error(
      'FAIL: Database allowed duplicate doctor row for the same userId!',
    );
  } catch (err: any) {
    if (err.message && err.message.includes('FAIL')) throw err;
    console.log(
      'PASS: Database strictly rejected duplicate doctor row with error code:',
      err.code || err.message,
    );
  }

  await ds.destroy();
  console.log('\n========================================');
  console.log('ALL BACKEND MULTI-ACCOUNT ISOLATION TESTS PASSED!');
  console.log('========================================\n');
}

main().catch((err) => {
  console.error('\nTEST FAILED WITH ERROR:', err);
  process.exit(1);
});
