import { Router, type IRouter } from "express";
import healthRouter from "./health";
import meetiRouter from "./meeti";

const router: IRouter = Router();

router.use(healthRouter);
router.use(meetiRouter);

export default router;
