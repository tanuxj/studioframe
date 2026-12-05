import { get } from "./http";
import type { Availability } from "@/modules/sketch/provider";

export const availability = () => get<Availability>("/sketch/availability");
