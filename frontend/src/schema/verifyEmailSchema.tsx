import {z }from "zod";

export const verifyEmailSchema = z.object({
        email:z.string().email().min(1, "email is required"),
        otp:z.string().trim().regex(/^\d{6}$/, "OTP must be 6 digits").optional()
})

export type verifyEmailFromType = z.infer<typeof verifyEmailSchema>