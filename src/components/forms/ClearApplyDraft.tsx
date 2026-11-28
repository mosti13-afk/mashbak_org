"use client";

import { useEffect } from "react";
import { clearDraft } from "./ApplicationForm";

/** On the "application received" page: what was kept on the device while the form was filled is removed (PLAN D75). */
export function ClearApplyDraft() {
  useEffect(() => { clearDraft(); }, []);
  return null;
}
