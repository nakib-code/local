/**
 * One-shot seeder for a fresh (wiped) database.
 *
 * Reuses the project's own SeedService (same accounts/FAQs/medicines as the
 * built-in onModuleInit seed) without booting HTTP/Redis/Meilisearch, then:
 *   - normalizes the super-admin login to ceo.gobaadi@gmail.com
 *   - creates the doctor profile + Mon-Fri availability for Jannatuf
 *
 * Run: npx ts-node seed-fresh-db.ts
 */
import 'dotenv/config';
import * as bcrypt from 'bcrypt';
import { DataSource } from 'typeorm';

import dataSource from './src/data-source';
import { SeedService } from './src/seed/seed.service';
import { User } from './src/users/user.entity';
import { Animal } from './src/animals/animal.entity';
import { Doctor } from './src/doctors/doctor.entity';
import { Availability } from './src/doctors/availability.entity';
import { ChatMessage } from './src/chat/chat-message.entity';
import { Conversation } from './src/chat/conversation.entity';
import { Category } from './src/products/category.entity';
import { Brand } from './src/products/brand.entity';
import { Product } from './src/products/product.entity';
import { InventoryLedger } from './src/products/inventory-ledger.entity';
import { Livestock } from './src/livestock/livestock.entity';
import { Clinic } from './src/clinics/clinic.entity';
import { Service } from './src/services/service.entity';
import { Address } from './src/addresses/address.entity';
import { CartItem } from './src/cart/cart-item.entity';
import { WishlistItem } from './src/wishlist/wishlist-item.entity';
import { Order } from './src/orders/order.entity';
import { OrderItem } from './src/orders/order-item.entity';
import { Transaction } from './src/payments/transaction.entity';
import { Delivery } from './src/delivery/delivery.entity';
import { Review } from './src/reviews/review.entity';
import { Notification } from './src/notifications/notification.entity';
import { AiDiagnosis } from './src/ai-diagnosis/ai-diagnosis.entity';
import { Faq } from './src/faqs/faq.entity';
import { Medicine } from './src/medicines/medicine.entity';
import {
  Admin,
  AdminRole,
  AdminDesignation,
  AdminStatus,
} from './src/admin/entities/admin.entity';

const FARMER_EMAIL = 'atifaslam2838@gmail.com';
const DOCTOR_EMAIL = 'Jannatuf2838@gmail.com';
const SUPER_ADMIN_EMAIL = 'ceo.gobaadi@gmail.com';

async function main() {
  const ds: DataSource = dataSource;
  await ds.initialize();

  // --- 1. Built-in seed: FAQs, medicines, users (incl. farmer + doctor), admins
  const svc = new SeedService(
    ds.getRepository(User),
    ds.getRepository(Animal),
    ds.getRepository(Doctor),
    ds.getRepository(Availability),
    ds.getRepository(ChatMessage),
    ds.getRepository(Conversation),
    ds.getRepository(Category),
    ds.getRepository(Brand),
    ds.getRepository(Product),
    ds.getRepository(InventoryLedger),
    ds.getRepository(Livestock),
    ds.getRepository(Clinic),
    ds.getRepository(Service),
    ds.getRepository(Address),
    ds.getRepository(CartItem),
    ds.getRepository(WishlistItem),
    ds.getRepository(Order),
    ds.getRepository(OrderItem),
    ds.getRepository(Transaction),
    ds.getRepository(Delivery),
    ds.getRepository(Review),
    ds.getRepository(Notification),
    ds.getRepository(AiDiagnosis),
    ds.getRepository(Admin),
    ds.getRepository(Faq),
    ds.getRepository(Medicine),
  );
  await svc.onModuleInit();

  // --- 2. Super admin: user-specified login (seed ships ceo.gobadi@... typo)
  const adminRepo = ds.getRepository(Admin);
  const ceoHash = await bcrypt.hash(SUPER_ADMIN_EMAIL, 10);
  let ceo = await adminRepo.findOne({
    where: { email: SUPER_ADMIN_EMAIL },
  });
  if (!ceo) {
    const legacy = await adminRepo.findOne({
      where: { email: 'ceo.gobadi@gmail.com' },
    });
    if (legacy) {
      legacy.email = SUPER_ADMIN_EMAIL;
      legacy.password = ceoHash;
      ceo = await adminRepo.save(legacy);
      console.log(`super admin re-emailled to ${SUPER_ADMIN_EMAIL}`);
    } else {
      ceo = await adminRepo.save({
        name: 'Super Admin',
        email: SUPER_ADMIN_EMAIL,
        password: ceoHash,
        role: AdminRole.SUPER_ADMIN,
        designation: AdminDesignation.DEVELOPER,
        verified: true,
        status: AdminStatus.ACTIVE,
      });
      console.log(`super admin created: ${SUPER_ADMIN_EMAIL}`);
    }
  } else {
    ceo.password = ceoHash;
    ceo = await adminRepo.save(ceo);
    console.log(`super admin password reset for ${SUPER_ADMIN_EMAIL}`);
  }

  // --- 3. Doctor profile: /doctors/me 403s without a doctors row, and seeded
  //        users are verified=true so the OTP auto-profile path never runs.
  const userRepo = ds.getRepository(User);
  const doctorRepo = ds.getRepository(Doctor);
  const availRepo = ds.getRepository(Availability);
  const jannat = await userRepo.findOne({ where: { email: DOCTOR_EMAIL } });
  if (!jannat) throw new Error(`doctor user not found: ${DOCTOR_EMAIL}`);

  let doctor = await doctorRepo.findOne({ where: { userId: jannat.id } });
  if (!doctor) {
    doctor = await doctorRepo.save({
      userId: jannat.id,
      name: 'Jannatuf',
      specialty: 'General',
      experience: '0 Years',
      avatar: '',
      bio: '',
      isVerified: true,
    });
    console.log(`doctor profile created for ${DOCTOR_EMAIL}`);
  } else {
    console.log(`doctor profile already exists (id=${doctor.id})`);
  }

  const availCount = await availRepo.count({ where: { doctorId: doctor.id } });
  if (availCount === 0) {
    await availRepo.save(
      [1, 2, 3, 4, 5].map((dayOfWeek) => ({
        doctorId: doctor.id,
        dayOfWeek, // Mon-Fri, matching the original seed
        startTime: '09:00',
        endTime: '17:00',
        slotDurationMinutes: 30,
        bufferMinutes: 10,
      })),
    );
    console.log(`availability seeded for doctor id=${doctor.id}`);
  }

  // --- 4. Summary
  const counts = {
    users: await ds.getRepository(User).count(),
    admins: await ds.getRepository(Admin).count(),
    doctors: await ds.getRepository(Doctor).count(),
    availability: await availRepo.count(),
    faqs: await ds.getRepository(Faq).count(),
    medicines: await ds.getRepository(Medicine).count(),
  };
  console.log('SEED SUMMARY:', JSON.stringify(counts));

  const farmer = await userRepo.findOne({ where: { email: FARMER_EMAIL } });
  console.log(
    'farmer account:',
    farmer ? `OK role=${farmer.role} verified=${farmer.verified}` : 'MISSING',
  );

  await ds.destroy();
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('SEED FAILED:', err);
    process.exit(1);
  });
