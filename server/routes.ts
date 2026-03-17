import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import session from "express-session";

declare module 'express-session' {
  interface SessionData {
    userId: number;
  }
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  app.use(session({
    secret: process.env.SESSION_SECRET || 'dev_secret',
    resave: false,
    saveUninitialized: false,
  }));

  // Seed DB
  async function seedDatabase() {
    const existingUsers = await storage.getDrivers();
    if (existingUsers.length === 0) {
      await storage.createUser({ username: "admin", password: "admin123", role: "admin" });
      const driver1 = await storage.createUser({ username: "driver1", password: "driver123", role: "truck_driver" });
      const driver2 = await storage.createUser({ username: "driver2", password: "driver123", role: "motor_driver" });
      
      await storage.addLocation({ userId: driver1.id, latitude: 8.1462, longitude: 123.2731, speed: 15 });
      await storage.addLocation({ userId: driver2.id, latitude: 8.1550, longitude: 123.2800, speed: 20 });
    }
  }
  seedDatabase().catch(console.error);

  // Auth Routes
  app.post(api.auth.login.path, async (req, res) => {
    try {
      const input = api.auth.login.input.parse(req.body);
      const user = await storage.getUserByUsername(input.username);
      if (!user || user.password !== input.password) {
        return res.status(401).json({ message: "Invalid username or password" });
      }
      req.session.userId = user.id;
      res.json(user);
    } catch (err) {
      res.status(401).json({ message: "Invalid request" });
    }
  });

  app.post(api.auth.logout.path, (req, res) => {
    req.session.destroy(() => {
      res.json({ message: "Logged out" });
    });
  });

  app.get(api.auth.me.path, async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }
    const user = await storage.getUser(req.session.userId);
    if (!user) {
      return res.status(401).json({ message: "Not authenticated" });
    }
    res.json(user);
  });

  // Drivers Routes
  app.get(api.drivers.list.path, async (req, res) => {
    const drivers = await storage.getDrivers();
    res.json(drivers);
  });

  app.post(api.drivers.create.path, async (req, res) => {
    try {
      if (!req.session.userId) {
        return res.status(400).json({ message: "Not authorized", field: "auth" });
      }
      const currentUser = await storage.getUser(req.session.userId);
      if (currentUser?.role !== 'admin') {
        return res.status(400).json({ message: "Only admin can create drivers", field: "auth" });
      }

      const input = api.drivers.create.input.parse(req.body);
      const existing = await storage.getUserByUsername(input.username);
      if (existing) {
        return res.status(400).json({ message: "Username already exists", field: "username" });
      }
      const driver = await storage.createUser(input);
      res.status(201).json(driver);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].message,
          field: err.errors[0].path.join('.'),
        });
      }
      res.status(400).json({ message: "Invalid request", field: "general" });
    }
  });

  // Locations Routes
  app.post(api.locations.update.path, async (req, res) => {
    try {
      if (!req.session.userId) {
        return res.status(401).json({ message: "Not authenticated" });
      }
      const input = api.locations.update.input.parse(req.body);
      const location = await storage.addLocation({
        userId: req.session.userId,
        latitude: input.latitude,
        longitude: input.longitude,
        speed: input.speed ?? null
      });
      res.status(201).json(location);
    } catch (err) {
      res.status(401).json({ message: "Invalid request" });
    }
  });

  app.get(api.locations.history.path, async (req, res) => {
    const userId = Number(req.params.userId);
    const history = await storage.getLocationHistory(userId);
    res.json(history);
  });

  app.get(api.locations.latest.path, async (req, res) => {
    const latest = await storage.getLatestLocations();
    res.json(latest);
  });

  // Trips Routes
  app.post(api.trips.start.path, async (req, res) => {
    try {
      if (!req.session.userId) {
        return res.status(401).json({ message: "Not authenticated" });
      }
      const input = api.trips.start.input.parse(req.body);
      const trip = await storage.startTrip({
        userId: req.session.userId,
        destinationName: input.destinationName,
        destinationLat: input.destinationLat,
        destinationLng: input.destinationLng,
        originName: input.originName ?? null,
        originLat: input.originLat,
        originLng: input.originLng,
        status: 'active',
      });
      const user = await storage.getUser(req.session.userId);
      res.status(201).json({ ...trip, user });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message, field: err.errors[0].path.join('.') });
      }
      res.status(400).json({ message: "Invalid request" });
    }
  });

  app.delete(api.trips.end.path, async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }
    await storage.endTrip(req.session.userId);
    res.json({ message: "Trip ended" });
  });

  app.get(api.trips.myActive.path, async (req, res) => {
    if (!req.session.userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }
    const trip = await storage.getActiveTrip(req.session.userId);
    res.json(trip ?? null);
  });

  app.get(api.trips.allActive.path, async (req, res) => {
    const activeTrips = await storage.getAllActiveTrips();
    res.json(activeTrips);
  });

  return httpServer;
}
