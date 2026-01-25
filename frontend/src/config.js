// API Configuration
// In production, VITE_API_URL should be set to the Cloud Run backend URL
// In development, the Vite proxy handles /api/* requests

export const API_URL = import.meta.env.VITE_API_URL || '';
