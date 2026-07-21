import { Router, type Router as ExpressRouter } from "express";
import { healthController, readinessController } from "./health.controller.js";

export const healthRouter: ExpressRouter = Router();

healthRouter.get("/health", healthController);
healthRouter.get("/ready", readinessController);
