
import { createApi } from '@reduxjs/toolkit/query/react';
import { doctorPortalApi } from './doctorPortalApi';
import { baseQueryWithReauth } from './base-query-with-reauth';

export interface DoctorSummary {
  id: number;
  name: string;
  specialty: string;
  experience: string;
  rating: number;
  avatar: string;
  bio: string;
  specializations?: string[];
  location?: string;
  reviewCount?: number;
}

export interface BookSlotRequest {
  doctorId: string;
  date: string;
  time: string;
  consultationType?: string;
  animalId?: number;
  reasonForConsultation?: string;
  symptoms?: string[];
}

export interface GetSlotsRequest {
  doctorId: string;
  date: string;
}

export const doctorsApi = createApi({
  reducerPath: 'doctorsApi',

  baseQuery: baseQueryWithReauth,

  tagTypes: ['Doctor', 'Slot'],

  endpoints: (builder) => ({
    // Get all doctors
    getDoctors: builder.query<DoctorSummary[], void>({
      query: () => '/doctors',

      providesTags: (result) =>
        result
          ? [
              ...result.map((doctor) => ({
                type: 'Doctor' as const,
                id: doctor.id,
              })),
              { type: 'Doctor', id: 'LIST' },
            ]
          : [{ type: 'Doctor', id: 'LIST' }],
    }),

    // Get doctor by ID
    getDoctorById: builder.query<DoctorSummary, string>({
      query: (id) => `/doctors/${id}`,

      providesTags: (_result, _error, id) => [
        { type: 'Doctor', id },
      ],
    }),

    // Get available slots
    getSlots: builder.query<string[], GetSlotsRequest>({
      query: ({ doctorId, date }) =>
        `/doctors/${doctorId}/slots?date=${encodeURIComponent(date)}`,

      providesTags: (_result, _error, { doctorId, date }) => [
        {
          type: 'Slot',
          id: `${doctorId}-${date}`,
        },
      ],
    }),

    // Book appointment
    bookSlot: builder.mutation<void, BookSlotRequest>({
      query: (body) => {
        console.log('Booking API Request:', body);

        return {
          url: '/doctors/book',
          method: 'POST',
          body,
        };
      },

      // Invalidate cache only when booking succeeds
      invalidatesTags: (_result, error, { doctorId, date }) =>
        error
          ? []
          : [
              {
                type: 'Slot',
                id: `${doctorId}-${date}`,
              },
            ],

      async onQueryStarted(_args, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;

          console.log('Booking API Success');

          dispatch(
            doctorPortalApi.util.invalidateTags(['DoctorBookings'])
          );
        } catch (error) {
          console.error('Booking API Error:', error);
        }
      },
    }),
  }),
});

export const {
  useGetDoctorsQuery,
  useGetDoctorByIdQuery,
  useGetSlotsQuery,
  useBookSlotMutation,
} = doctorsApi;
