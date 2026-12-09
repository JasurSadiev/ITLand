import { z } from "zod";

// Database timestamps use explicit UTC offsets; both those and ISO Z are valid.
export const lessonStartSchema = z.string().datetime({ offset: true });