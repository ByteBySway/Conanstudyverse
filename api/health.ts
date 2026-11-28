import type { VercelRequest, VercelResponse } from "@vercel/node";

export default function handler(
  req: VercelRequest,
  res: VercelResponse
) {
  res.setHeader("Content-Type", "application/json");

  if (req.method !== "GET") {
    return res.status(405).json({
      success: false,
      error: "Method not allowed"
    });
  }

  return res.status(200).json({
    success: true,
    message: "CONAN AI Backend is working!",
    service: "CONAN AI",
    environment: process.env.NODE_ENV,
    timestamp: new Date().toISOString()
  });
}
