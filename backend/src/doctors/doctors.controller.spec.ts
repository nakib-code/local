import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { DoctorsController } from './doctors.controller';
import { DoctorsService, Doctor } from './doctors.service';
import { Repository } from 'typeorm';
import { Buffer } from 'node:buffer';
import { Appointment } from '../appointments/appointment.entity';
import { DoctorTimeOff } from '../time-off/doctor-time-off.entity';
import type { JwtPayload } from '../auth/jwt-payload.interface';

jest.mock('../meilisearch/meilisearch.service', () => ({
  MeilisearchService: class MeilisearchService {},
}));

describe('DoctorsController', () => {
  let controller: DoctorsController;
  let mockDoctorsService: Partial<Record<keyof DoctorsService, jest.Mock>>;
  let mockAppointmentRepo: Partial<
    Record<keyof Repository<Appointment>, jest.Mock>
  >;
  let mockTimeOffRepo: Partial<
    Record<keyof Repository<DoctorTimeOff>, jest.Mock>
  >;

  const mockUser: JwtPayload = {
    sub: 42,
    role: 'DOCTOR' as JwtPayload['role'],
  };

  const mockDoctor: Doctor = {
    id: 10,
    userId: 42,
    name: 'Dr. Jane Smith',
    specialty: 'Cardiology',
    bio: '',
    avatar: 'https://example.com/avatar.jpg',
    experience: '8',
    consultationFee: 500,
    rating: 4.8,
    isVerified: false,
    qualifications: ['MBBS', 'FCPS'],
    specializations: ['Cardiology'],
    experiences: [],
    clinics: [],
    credentialDocuments: [],
  };

  const mockFile: any = {
    fieldname: 'file',
    originalname: 'test.jpg',
    encoding: '7bit',
    mimetype: 'image/jpeg',
    buffer: Buffer.from('dummy image content'),
    size: 19,
  };

  beforeEach(() => {
    mockDoctorsService = {
      getDoctors: jest.fn(),
      getOrCreateDoctorProfile: jest.fn().mockResolvedValue(mockDoctor),
      updateProfile: jest.fn().mockResolvedValue(mockDoctor),
      uploadPhoto: jest.fn().mockResolvedValue({
        ...mockDoctor,
        avatar: 'https://s3.example.com/photo.jpg',
      }),
      uploadExperienceCertificate: jest
        .fn()
        .mockResolvedValue({ url: 'https://s3.example.com/cert.pdf' }),
      uploadCredentialDocument: jest.fn().mockResolvedValue({
        ...mockDoctor,
        credentialDocuments: ['https://s3.example.com/cred.pdf'],
      }),
      updateCredentialDocuments: jest.fn().mockResolvedValue(mockDoctor),
      getDoctorById: jest
        .fn()
        .mockResolvedValue({ ...mockDoctor, reviewCount: 5 }),
      getDoctorByUserId: jest.fn().mockResolvedValue(mockDoctor),
      getAvailability: jest.fn().mockResolvedValue([]),
      setAvailability: jest.fn().mockResolvedValue([]),
      updateSingleDay: jest.fn().mockResolvedValue({} as any),
      updateQualifications: jest.fn().mockResolvedValue(mockDoctor),
      updateSpecializations: jest.fn().mockResolvedValue(mockDoctor),
      updateExperiences: jest.fn().mockResolvedValue(mockDoctor),
    };

    mockAppointmentRepo = {
      createQueryBuilder: jest.fn(),
    };

    mockTimeOffRepo = {
      find: jest.fn(),
    };

    controller = new DoctorsController(
      mockDoctorsService as unknown as DoctorsService,
      mockAppointmentRepo as unknown as Repository<Appointment>,
      mockTimeOffRepo as unknown as Repository<DoctorTimeOff>,
    );
  });

  describe('uploadMyPhoto', () => {
    it('throws BadRequestException if no file is provided', async () => {
      await expect(
        controller.uploadMyPhoto(
          mockUser,
          undefined as unknown as Express.Multer.File,
        ),
      ).rejects.toThrow(new BadRequestException('A file is required'));
    });

    it('uploads photo and returns updated doctor profile', async () => {
      const result = await controller.uploadMyPhoto(mockUser, mockFile);
      expect(mockDoctorsService.getOrCreateDoctorProfile).toHaveBeenCalledWith(
        42,
      );
      expect(mockDoctorsService.uploadPhoto).toHaveBeenCalledWith(42, mockFile);
      expect(result.avatar).toBe('https://s3.example.com/photo.jpg');
    });
  });

  describe('uploadExperienceCertificate', () => {
    it('throws BadRequestException if no file is provided', async () => {
      await expect(
        controller.uploadExperienceCertificate(
          undefined as unknown as Express.Multer.File,
        ),
      ).rejects.toThrow(new BadRequestException('A file is required'));
    });

    it('uploads experience certificate and returns url', async () => {
      const result = await controller.uploadExperienceCertificate(mockFile);
      expect(
        mockDoctorsService.uploadExperienceCertificate,
      ).toHaveBeenCalledWith(mockFile);
      expect(result).toEqual({ url: 'https://s3.example.com/cert.pdf' });
    });
  });

  describe('uploadMyCredentialDocument', () => {
    it('throws BadRequestException if no file is provided', async () => {
      await expect(
        controller.uploadMyCredentialDocument(
          mockUser,
          undefined as unknown as Express.Multer.File,
        ),
      ).rejects.toThrow(new BadRequestException('A file is required'));
    });

    it('uploads credential document and returns updated doctor profile', async () => {
      const result = await controller.uploadMyCredentialDocument(
        mockUser,
        mockFile,
      );
      expect(mockDoctorsService.getOrCreateDoctorProfile).toHaveBeenCalledWith(
        42,
      );
      expect(mockDoctorsService.uploadCredentialDocument).toHaveBeenCalledWith(
        42,
        mockFile,
      );
      expect(result.credentialDocuments).toEqual([
        'https://s3.example.com/cred.pdf',
      ]);
    });
  });

  describe('updateMyCredentialDocuments', () => {
    it('throws BadRequestException if documents is not an array', async () => {
      await expect(
        controller.updateMyCredentialDocuments(
          mockUser,
          'not-an-array' as unknown as string[],
        ),
      ).rejects.toThrow(
        new BadRequestException('documents must be an array of strings'),
      );
    });

    it('updates credential documents successfully', async () => {
      const docs = ['https://bucket.s3.amazonaws.com/doc1.pdf'];
      await controller.updateMyCredentialDocuments(mockUser, docs);
      expect(mockDoctorsService.getOrCreateDoctorProfile).toHaveBeenCalledWith(
        42,
      );
      expect(mockDoctorsService.updateCredentialDocuments).toHaveBeenCalledWith(
        42,
        docs,
      );
    });
  });

  describe('setAvailability', () => {
    it('throws ForbiddenException when doctor id does not match user doctor profile', async () => {
      (mockDoctorsService.getDoctorByUserId as jest.Mock).mockResolvedValueOnce(
        { id: 99 },
      );
      await expect(
        controller.setAvailability('10', { entries: [] }, mockUser),
      ).rejects.toThrow(
        new ForbiddenException('You may only manage your own availability'),
      );
    });

    it('replaces availability when authorized', async () => {
      await controller.setAvailability('10', { entries: [] }, mockUser);
      expect(mockDoctorsService.setAvailability).toHaveBeenCalledWith(10, []);
    });
  });

  describe('updateSingleDay', () => {
    it('throws ForbiddenException when doctor id does not match', async () => {
      (mockDoctorsService.getDoctorByUserId as jest.Mock).mockResolvedValueOnce(
        { id: 99 },
      );
      await expect(
        controller.updateSingleDay(
          '10',
          '1',
          { startTime: '09:00', endTime: '17:00' },
          mockUser,
        ),
      ).rejects.toThrow(
        new ForbiddenException('You may only manage your own availability'),
      );
    });

    it('updates single day availability when authorized', async () => {
      await controller.updateSingleDay(
        '10',
        '1',
        { startTime: '09:00', endTime: '17:00' },
        mockUser,
      );
      expect(mockDoctorsService.updateSingleDay).toHaveBeenCalledWith(10, 1, {
        startTime: '09:00',
        endTime: '17:00',
      });
    });
  });
});
