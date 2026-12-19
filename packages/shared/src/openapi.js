import { z } from "zod";
import {
  registerSchema,
  loginSchema,
  updateMeSchema,
  askTutorSchema,
  generateQuizSchema,
  submitQuizSchema,
  generatePlanSchema,
  careerGenerateSchema,
  generateAssignmentSchema,
  submitAssignmentSchema,
  createDoubtSchema,
  createAnswerSchema,
} from "./schemas.js";

function toSchema(zodSchema) {
  try {
    return z.toJSONSchema(zodSchema);
  } catch {
    return { type: "object" };
  }
}

export function buildOpenApiSpec() {
  return {
    openapi: "3.1.0",
    info: {
      title: "EduMind AI API",
      version: "1.0.0",
      description: "Personalized learning platform API (generated from @edumind/shared zod schemas).",
    },
    paths: {
      "/api/health": { get: { summary: "Liveness check", responses: { 200: { description: "OK" } } } },
      "/api/ready": { get: { summary: "Readiness check (MongoDB + AI providers)", responses: { 200: { description: "Ready" }, 503: { description: "Not ready" } } } },
      "/api/auth/register": {
        post: {
          summary: "Register a new learner",
          requestBody: { required: true, content: { "application/json": { schema: toSchema(registerSchema) } } },
          responses: { 201: { description: "Created" }, 400: { description: "Validation error" }, 409: { description: "Email exists" } },
        },
      },
      "/api/auth/login": {
        post: {
          summary: "Sign in",
          requestBody: { required: true, content: { "application/json": { schema: toSchema(loginSchema) } } },
          responses: { 200: { description: "Authenticated" }, 401: { description: "Invalid credentials" } },
        },
      },
      "/api/auth/demo": {
        post: { summary: "Sign in as the seeded demo guest", responses: { 200: { description: "Authenticated" } } },
      },
      "/api/auth/me": {
        get: { summary: "Get current user", responses: { 200: { description: "User profile" } } },
        put: {
          summary: "Update current user profile",
          requestBody: { required: true, content: { "application/json": { schema: toSchema(updateMeSchema) } } },
          responses: { 200: { description: "Updated" } },
        },
      },
      "/api/tutor/ask": {
        post: {
          summary: "Ask the AI tutor",
          requestBody: { required: true, content: { "application/json": { schema: toSchema(askTutorSchema) } } },
          responses: { 200: { description: "Answer" }, 503: { description: "AI_UNAVAILABLE" } },
        },
      },
      "/api/quiz/generate": {
        post: {
          summary: "Generate an AI quiz",
          requestBody: { required: true, content: { "application/json": { schema: toSchema(generateQuizSchema) } } },
          responses: { 201: { description: "Quiz created" }, 503: { description: "AI_UNAVAILABLE" } },
        },
      },
      "/api/quiz/{id}/submit": {
        post: {
          summary: "Submit quiz answers for server-side grading",
          requestBody: { required: true, content: { "application/json": { schema: toSchema(submitQuizSchema) } } },
          responses: { 200: { description: "Graded" } },
        },
      },
      "/api/planner/generate": {
        post: {
          summary: "Generate an AI study plan",
          requestBody: { required: true, content: { "application/json": { schema: toSchema(generatePlanSchema) } } },
          responses: { 201: { description: "Plan generated" }, 503: { description: "AI_UNAVAILABLE" } },
        },
      },
      "/api/career/generate": {
        post: {
          summary: "Generate career recommendations",
          requestBody: { required: true, content: { "application/json": { schema: toSchema(careerGenerateSchema) } } },
          responses: { 201: { description: "Plan created" }, 503: { description: "AI_UNAVAILABLE" } },
        },
      },
      "/api/assignments/generate": {
        post: {
          summary: "Generate an assignment brief",
          requestBody: { required: true, content: { "application/json": { schema: toSchema(generateAssignmentSchema) } } },
          responses: { 201: { description: "Assignment created" }, 503: { description: "AI_UNAVAILABLE" } },
        },
      },
      "/api/assignments/{id}/submit": {
        post: {
          summary: "Submit an assignment for AI grading",
          requestBody: { required: true, content: { "application/json": { schema: toSchema(submitAssignmentSchema) } } },
          responses: { 200: { description: "Graded" }, 503: { description: "AI_UNAVAILABLE" } },
        },
      },
      "/api/doubts": {
        post: {
          summary: "Post a doubt (optionally with an AI answer)",
          requestBody: { required: true, content: { "application/json": { schema: toSchema(createDoubtSchema) } } },
          responses: { 201: { description: "Doubt created" } },
        },
      },
      "/api/doubts/{id}/answers": {
        post: {
          summary: "Post a peer answer to a doubt",
          requestBody: { required: true, content: { "application/json": { schema: toSchema(createAnswerSchema) } } },
          responses: { 201: { description: "Answer posted" } },
        },
      },
      "/api/jobs/{id}": {
        get: { summary: "Poll a background job status", responses: { 200: { description: "Job status" }, 404: { description: "Not found" } } },
      },
    },
  };
}
