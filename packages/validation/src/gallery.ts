import { GALLERY_STATUSES, GALLERY_VISIBILITIES } from "@coconaesh/types";
import { z } from "zod";

export const galleryVisibilitySchema = z.enum(GALLERY_VISIBILITIES);
export const galleryStatusSchema = z.enum(GALLERY_STATUSES);