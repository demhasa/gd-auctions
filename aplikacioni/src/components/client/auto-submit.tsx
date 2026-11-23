"use client";

import type { ComponentProps } from "react";
import { Select } from "@/components/ui";

/** A <select> that submits its form when changed (progressive enhancement over a GET form). */
export function AutoSubmitSelect(props: ComponentProps<"select">) {
  return <Select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}
