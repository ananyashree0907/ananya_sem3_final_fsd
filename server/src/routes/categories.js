import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { listCategories } from "../services/categoryService.js";
import { asyncHandler } from "../utils/httpError.js";
import { serializeCategory } from "../utils/serializers.js";

const router = Router();
router.use(requireAuth);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const categories = await listCategories({ activeOnly: true });
    res.json({ items: categories.map(serializeCategory) });
  })
);

export default router;
