import connectDB from '@/app/config/database';
import User from '@/app/models/User';
import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { clientIp, rateLimited, tooMany } from '@/app/lib/security';

const generateToken = (id) => {
    return jwt.sign({ id }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRE,
    });
};

export async function POST(req) {
    // 5 sign-ups / hour / IP
    if (rateLimited('signup:' + clientIp(req), 5, 60 * 60 * 1000)) return tooMany();
    await connectDB();

    try {
        const { name, email, password } = await req.json();

        // Validation
        if (!name || !email || !password || [name, email, password].some((v) => typeof v !== 'string')) {
            return NextResponse.json(
                { success: false, message: 'Please provide all required fields' },
                { status: 400 }
            );
        }

        if (name.length > 100 || email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
            return NextResponse.json({ success: false, message: 'Please enter a valid name and email' }, { status: 400 });
        }
        if (password.length < 8 || password.length > 200) {
            return NextResponse.json({ success: false, message: 'Password must be at least 8 characters' }, { status: 400 });
        }

        // Check if user already exists
        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return NextResponse.json(
                { success: false, message: 'User with this email already exists' },
                { status: 400 }
            );
        }

        // Create user
        const user = await User.create({
            name,
            email,
            password,
        });

        const token = generateToken(user._id);

        return NextResponse.json(
            {
                success: true,
                message: 'User signed up successfully',
                data: {
                    user: {
                        id: user._id,
                        name: user.name,
                        email: user.email,
                        role: user.role,
                        createdAt: user.createdAt,
                    },
                    token,
                },
            },
            { status: 201 }
        );
    } catch (error) {
        return NextResponse.json(
            { success: false, message: 'Error creating user' },
            { status: 500 }
        );
    }
}
