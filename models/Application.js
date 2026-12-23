import mongoose from "mongoose";

const applicationSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    program: { type: String, required: true }, // Stores the selected course
    schedule: { type: String, default: "Weekday Cohort" },
    status: { type: String, default: "Pending" },
  },
  { timestamps: true },
);

export default mongoose.model("Application", applicationSchema);
