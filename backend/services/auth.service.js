import User from "../models/User.js";
import bcrypt from "bcryptjs";

const VALID_ROLES = ["lender", "borrower", "admin"];

function toPublicUser(user) {
  return {
    id: user._id.toString(),
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
  };
}

function fail(message, status) {
  throw Object.assign(new Error(message), { status });
}

export async function register({ firstName, lastName, email, role, password, confirm }) {
  if (!firstName || !lastName || !email || !role || !password || !confirm) {
    fail("All fields are required.", 400);
  }
  if (!VALID_ROLES.includes(role)) {
    fail("Invalid role.", 400);
  }
  if (password !== confirm) {
    fail("Passwords do not match.", 400);
  }
  if (password.length < 6) {
    fail("Password must be at least 6 characters.", 400);
  }

  const normalizedEmail = String(email).toLowerCase();
  if (await User.findOne({ email: normalizedEmail })) {
    fail("Email already registered.", 409);
  }

  const hash = await bcrypt.hash(password, 10);
  const user = await User.create({
    firstName,
    lastName,
    email: normalizedEmail,
    password: hash,
    role,
  });

  return toPublicUser(user);
}

export async function login({ email, password }) {
  if (!email || !password) {
    fail("Email and password are required.", 400);
  }

  const user = await User.findOne({ email: String(email).toLowerCase() });
  if (!user) {
    fail("Invalid email or password.", 401);
  }

  const match = await bcrypt.compare(password, user.password);
  if (!match) {
    fail("Invalid email or password.", 401);
  }

  return toPublicUser(user);
}