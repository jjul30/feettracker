import { db } from "./db";
import {
  users,
  locations,
  trips,
  type InsertUser,
  type InsertLocation,
  type InsertTrip,
  type User,
  type Location,
  type Trip,
} from "@shared/schema";
import { eq, desc, and } from "drizzle-orm";

export interface IStorage {
  getUser(id: number): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  getDrivers(): Promise<User[]>;
  addLocation(location: InsertLocation): Promise<Location>;
  getLatestLocations(): Promise<(Location & { user?: User })[]>;
  getLocationHistory(userId: number): Promise<Location[]>;
  startTrip(trip: InsertTrip): Promise<Trip>;
  endTrip(userId: number): Promise<void>;
  getActiveTrip(userId: number): Promise<Trip | undefined>;
  getAllActiveTrips(): Promise<(Trip & { user?: User })[]>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async getDrivers(): Promise<User[]> {
    const allUsers = await db.select().from(users);
    return allUsers.filter(u => u.role === 'truck_driver' || u.role === 'motor_driver');
  }

  async addLocation(insertLocation: InsertLocation): Promise<Location> {
    const [location] = await db.insert(locations).values(insertLocation).returning();
    return location;
  }

  async getLatestLocations(): Promise<(Location & { user?: User })[]> {
    const allLocations = await db.select().from(locations).orderBy(desc(locations.timestamp));
    const allUsers = await db.select().from(users);
    
    const latestPerUser = new Map<number, Location>();
    for (const loc of allLocations) {
      if (!latestPerUser.has(loc.userId)) {
        latestPerUser.set(loc.userId, loc);
      }
    }
    
    return Array.from(latestPerUser.values()).map(loc => ({
      ...loc,
      user: allUsers.find(u => u.id === loc.userId)
    }));
  }

  async getLocationHistory(userId: number): Promise<Location[]> {
    return await db.select().from(locations).where(eq(locations.userId, userId)).orderBy(desc(locations.timestamp));
  }

  async startTrip(insertTrip: InsertTrip): Promise<Trip> {
    // End any existing active trip first
    await db.update(trips)
      .set({ status: 'completed' })
      .where(and(eq(trips.userId, insertTrip.userId), eq(trips.status, 'active')));
    
    const [trip] = await db.insert(trips).values(insertTrip).returning();
    return trip;
  }

  async endTrip(userId: number): Promise<void> {
    await db.update(trips)
      .set({ status: 'completed' })
      .where(and(eq(trips.userId, userId), eq(trips.status, 'active')));
  }

  async getActiveTrip(userId: number): Promise<Trip | undefined> {
    const [trip] = await db.select().from(trips)
      .where(and(eq(trips.userId, userId), eq(trips.status, 'active')))
      .orderBy(desc(trips.createdAt));
    return trip;
  }

  async getAllActiveTrips(): Promise<(Trip & { user?: User })[]> {
    const activeTrips = await db.select().from(trips)
      .where(eq(trips.status, 'active'))
      .orderBy(desc(trips.createdAt));
    const allUsers = await db.select().from(users);
    
    return activeTrips.map(trip => ({
      ...trip,
      user: allUsers.find(u => u.id === trip.userId)
    }));
  }
}

export const storage = new DatabaseStorage();
