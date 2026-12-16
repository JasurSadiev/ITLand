import { z } from "zod";

const link = z.string().trim().max(2048).url().refine((value) => /^https?:\/\//i.test(value), "Enter a valid http or https link");
export const projectTypes = ["website", "game", "app", "other"] as const;
export const projectTypeLabels = { website: "Website", game: "Game", app: "App", other: "Other" } as const;
export type ProjectType = typeof projectTypes[number];

export const portfolioFormSchema = z.object({
  name: z.string().trim().min(1, "Enter a project name").max(160),
  imageUrl: link,
  codeUrl: link,
  description: z.string().trim().min(1, "Enter a description").max(5000),
  liveUrl: z.union([link, z.literal("")]),
  isPublic: z.boolean(),
  projectType: z.enum(projectTypes),
});
export type PortfolioForm = z.infer<typeof portfolioFormSchema>;
export type PortfolioProject = { id: string; student_id: string; name: string; image_url: string; code_url: string; description: string; live_url: string | null; is_public: boolean; project_type: ProjectType; created_at: string; updated_at: string };

export type HubProject = PortfolioProject & { student_name: string; like_count: number; view_count: number };
