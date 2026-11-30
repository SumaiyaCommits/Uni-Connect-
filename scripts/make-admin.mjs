// Creates one admin account. Admins cannot sign up through the website on purpose.
// Run with:  npm run make-admin -- "Full Name" email@uni.edu "a-strong-password"
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const [name, rawEmail, password] = process.argv.slice(2);
const email = (rawEmail ?? "").trim().toLowerCase();

if (!name || !email || !password) {
    console.error('Usage: npm run make-admin -- "Full Name" email@uni.edu "password"');
    process.exit(1);
}
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error("That email address does not look right.");
    process.exit(1);
}
if (password.length < 8) {
    console.error("The password must be at least 8 characters.");
    process.exit(1);
}
const uri = process.env.MONGODB_URI;
if (!uri) {
    console.error("MONGODB_URI is not set. Add it to .env.local first.");
    process.exit(1);
}

try {
    await mongoose.connect(uri);
    const collection = mongoose.connection.collection("users");
    await collection.createIndex({ email: 1 }, { unique: true });

    if (await collection.findOne({ email })) {
        console.error(`An account with ${email} already exists. Pick another email.`);
        process.exitCode = 1;
    } else {
        const now = new Date();
        await collection.insertOne({
            name: name.trim(),
            email,
            passwordHash: await bcrypt.hash(password, 10),
            role: "admin",
            createdAt: now,
            updatedAt: now,
        });
        console.log(`Admin account created: ${email}`);
    }
} catch (error) {
    console.error("Could not create the admin:", error.message);
    process.exitCode = 1;
} finally {
    await mongoose.disconnect();
}