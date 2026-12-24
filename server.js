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

app.use(cors());
app.use(express.json());

// Middleware to verify logged-in student token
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

// Health Check Route
app.get("/", (req, res) => {
  res.send("Zetta Academy API is running!");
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
    res
      .status(201)
      .json({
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
    res
      .status(201)
      .json({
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

// Connect to MongoDB and start server
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("✅ Connected to MongoDB");
    app.listen(PORT, () =>
      console.log(`🚀 Server running on https://onrender.com:${PORT}`),
    );
  })
  .catch((err) => console.error("❌ MongoDB connection error:", err));
