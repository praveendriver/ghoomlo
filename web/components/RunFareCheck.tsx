"use client";

import { useActionState } from "react";
import { runFareCheckAction } from "@/app/actions/fare-watch";
import type { FormState } from "@/app/actions/state";
import { SubmitButton } from "./SubmitButton";

export function RunFareCheck() {
  const [state, action] = useActionState<FormState>(runFareCheckAction, {});
  return (
    <form action={action} className="stack-sm">
      <div>
        <SubmitButton
          className="btn"
          pendingLabel="Checking fares… (up to a minute)"
        >
          Check fares now
        </SubmitButton>
      </div>
      {state.message && (
        <p className="notice ok" role="status">
          {state.message}
        </p>
      )}
      {state.error && (
        <p className="notice" role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}
