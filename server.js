import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "./models/User.js";
import Application from "./models/Application.js";
import Contact from "./models/Contact.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(
  cors({
    origin: [
      "https://github.io",
      "https://vercel.app",
      "http://localhost:5173",
    ],
    credentials: true,
  }),
);
app.use(express.json());

// Middleware to verify logged-in user token
const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }
  try {
    const token = authHeader.split(" ")[1];
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res
      .status(403)
      .json({ success: false, message: "Invalid or expired token" });
  }
};

// Middleware to verify Admin access (checks ADMIN_EMAIL or role === "admin")
const verifyAdmin = async (req, res, next) => {
  verifyToken(req, res, async () => {
    try {
      const user = await User.findById(req.user.id);
      const isAdmin =
        user?.role === "admin" ||
        (process.env.ADMIN_EMAIL &&
          user?.email?.toLowerCase() === process.env.ADMIN_EMAIL.toLowerCase());

      if (!isAdmin) {
        return res
          .status(403)
          .json({ success: false, message: "Admin access required" });
      }
      next();
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  });
};

// Root Route
app.get("/", (req, res) => {
  res.send("Zetta Academy API is running!");
});

// Public Health Check Route for UptimeRobot (Verifies Express + MongoDB)
app.get("/health", (req, res) => {
  const isDbConnected = mongoose.connection.readyState === 1;
  if (!isDbConnected) {
    return res.status(503).json({
      status: "error",
      database: "disconnected",
      timestamp: new Date().toISOString(),
    });
  }
  res.status(200).json({
    status: "ok",
    service: "zetta-academy-api",
    database: "connected",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

// Sign Up Route
app.post("/api/auth/signup", async (req, res) => {
  try {
    const { fullName, email, phone, password } = req.body;
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res
        .status(400)
        .json({ success: false, message: "Email already registered" });
    }
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({
      fullName,
      email,
      phone,
      password: hashedPassword,
    });
    const token = jwt.sign(
      { id: user._id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: "7d" },
    );

    res.status(201).json({
      success: true,
      token,
      user: { id: user._id, fullName: user.fullName, email: user.email },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Log In Route
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid email or password" });
    }
    const token = jwt.sign(
      { id: user._id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: "7d" },
    );

    res.status(200).json({
      success: true,
      token,
      user: { id: user._id, fullName: user.fullName, email: user.email },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Submit Bootcamp or Coaching Application
app.post("/api/apply", async (req, res) => {
  try {
    const newApplication = await Application.create(req.body);
    res.status(201).json({
      success: true,
      message: "Application submitted!",
      data: newApplication,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// Save Contact / Enterprise Inquiry
app.post("/api/contact", async (req, res) => {
  try {
    const newContact = await Contact.create(req.body);
    res.status(201).json({
      success: true,
      message: "Message sent successfully!",
      data: newContact,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// Fetch Logged-in Student's Applications (Used by Dashboard.jsx)
app.get("/api/my-applications", verifyToken, async (req, res) => {
  try {
    const myApps = await Application.find({ email: req.user.email }).sort({
      createdAt: -1,
    });
    res.status(200).json({ success: true, data: myApps });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Admin Dashboard Overview (Real MongoDB Stats + UptimeRobot Status)
app.get("/api/admin/overview", verifyAdmin, async (req, res) => {
  try {
    // 1. Fetch live UptimeRobot monitor data
    let serverHealth = {
      status: "Online",
      uptimeRatio: "100",
      responseTimeMs: 0,
    };

    if (process.env.UPTIMEROBOT_API_KEY) {
      const uptimeRes = await fetch("https://uptimerobot.com", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: process.env.UPTIMEROBOT_API_KEY,
          format: "json",
          response_times: 1,
          response_times_limit: 1,
        }),
      });
      const uptimeData = await uptimeRes.json();
      const monitor = uptimeData.monitors?.[0];
      if (monitor) {
        serverHealth = {
          status: monitor.status === 2 ? "Online" : "Offline",
          uptimeRatio: monitor.all_time_uptime_ratio || "99.9",
          responseTimeMs: monitor.response_times?.[0]?.value || 0,
        };
      }
    }

    // 2. Query your real MongoDB collections
    const [
      totalStudents,
      totalApplications,
      totalInquiries,
      recentUsers,
      recentApplications,
      recentContacts,
    ] = await Promise.all([
      User.countDocuments({}),
      Application.countDocuments({}),
      Contact.countDocuments({}),
      User.find({}).sort({ createdAt: -1 }).limit(5).select("fullName email createdAt"),
      Application.find({}).sort({ createdAt: -1 }).limit(5),
      Contact.find({}).sort({ createdAt: -1 }).limit(5),
    ]);

    res.status(200).json({
      serverHealth,
      stats: {
        totalStudents,
        activeCourses: totalApplications,
        monthlyRevenue: `${totalInquiries} Inquiries`,
      },
      recentStudents: recentUsers.map((u) => ({
        id: u._id,
        name: u.fullName,
        course: u.email,
        status: "Registered",
      })),
      recentPayments: recentApplications.map((appItem) => ({
        id: appItem._id.toString().slice(-6).toUpperCase(),
        student: appItem.fullName || appItem.name || appItem.email || "Applicant",
        amount: appItem.course || appItem.program || "Bootcamp",
        status: appItem.status || "Submitted",
        date: new Date(appItem.createdAt).toLocaleDateString("en-NG"),
      })),
      logs: recentContacts.map((c) => ({
        time: new Date(c.createdAt).toLocaleTimeString("en-NG", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        level: "INQUIRY",
        message: `${c.name || c.email}: ${c.subject || c.message?.slice(0, 60) || "New contact message"}`,
      })),
    });
  } catch (error) {
    console.error("Admin overview error:", error);
    res.status(500).json({ success: false, message: "Failed to load admin overview" });
  }
});

// Connect to MongoDB and start server
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("✅ Connected to MongoDB");
    app.listen(PORT, () =>
      console.log(`🚀 Server running on port ${PORT}`),
    );
  })
  .catch((err) => console.error("❌ MongoDB connection error:", err));
