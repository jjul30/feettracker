import { z } from 'zod';
import { insertUserSchema, insertLocationSchema, insertTripSchema } from './schema';

export const errorSchemas = {
  validation: z.object({ message: z.string(), field: z.string().optional() }),
  notFound: z.object({ message: z.string() }),
  internal: z.object({ message: z.string() }),
  unauthorized: z.object({ message: z.string() }),
};

export const userResponseSchema = z.object({
  id: z.number(),
  username: z.string(),
  role: z.string(),
  createdAt: z.any(),
});

export const locationResponseSchema = z.object({
  id: z.number(),
  userId: z.number(),
  latitude: z.number(),
  longitude: z.number(),
  speed: z.number().nullable(),
  timestamp: z.any(),
});

export const tripResponseSchema = z.object({
  id: z.number(),
  userId: z.number(),
  destinationName: z.string(),
  destinationLat: z.number(),
  destinationLng: z.number(),
  originName: z.string().nullable(),
  originLat: z.number(),
  originLng: z.number(),
  status: z.string(),
  createdAt: z.any(),
  user: userResponseSchema.optional(),
});

export const api = {
  auth: {
    login: {
      method: 'POST' as const,
      path: '/api/auth/login' as const,
      input: z.object({ username: z.string(), password: z.string() }),
      responses: {
        200: userResponseSchema,
        401: errorSchemas.unauthorized,
      },
    },
    logout: {
      method: 'POST' as const,
      path: '/api/auth/logout' as const,
      responses: {
        200: z.object({ message: z.string() }),
      },
    },
    me: {
      method: 'GET' as const,
      path: '/api/auth/me' as const,
      responses: {
        200: userResponseSchema,
        401: errorSchemas.unauthorized,
      }
    }
  },
  drivers: {
    list: {
      method: 'GET' as const,
      path: '/api/drivers' as const,
      responses: {
        200: z.array(userResponseSchema),
      }
    },
    create: {
      method: 'POST' as const,
      path: '/api/drivers' as const,
      input: insertUserSchema,
      responses: {
        201: userResponseSchema,
        400: errorSchemas.validation,
      }
    }
  },
  locations: {
    update: {
      method: 'POST' as const,
      path: '/api/locations' as const,
      input: z.object({ latitude: z.number(), longitude: z.number(), speed: z.number().nullable().optional() }),
      responses: {
        201: locationResponseSchema,
        401: errorSchemas.unauthorized,
      }
    },
    history: {
      method: 'GET' as const,
      path: '/api/locations/history/:userId' as const,
      responses: {
        200: z.array(locationResponseSchema),
      }
    },
    latest: {
      method: 'GET' as const,
      path: '/api/locations/latest' as const,
      responses: {
        200: z.array(locationResponseSchema.extend({ user: userResponseSchema.optional() })),
      }
    }
  },
  trips: {
    start: {
      method: 'POST' as const,
      path: '/api/trips' as const,
      input: z.object({
        destinationName: z.string(),
        destinationLat: z.number(),
        destinationLng: z.number(),
        originName: z.string().optional(),
        originLat: z.number(),
        originLng: z.number(),
      }),
      responses: {
        201: tripResponseSchema,
        400: errorSchemas.validation,
        401: errorSchemas.unauthorized,
      }
    },
    end: {
      method: 'DELETE' as const,
      path: '/api/trips/active' as const,
      responses: {
        200: z.object({ message: z.string() }),
        401: errorSchemas.unauthorized,
      }
    },
    myActive: {
      method: 'GET' as const,
      path: '/api/trips/me' as const,
      responses: {
        200: tripResponseSchema.nullable(),
        401: errorSchemas.unauthorized,
      }
    },
    allActive: {
      method: 'GET' as const,
      path: '/api/trips/active' as const,
      responses: {
        200: z.array(tripResponseSchema),
      }
    }
  }
};

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}

export type UserResponse = z.infer<typeof userResponseSchema>;
export type LocationResponse = z.infer<typeof locationResponseSchema>;
export type TripResponse = z.infer<typeof tripResponseSchema>;
