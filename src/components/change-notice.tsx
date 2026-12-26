"use client";

import { useState } from "react";

/**
 * Says so when the organiser changes something while a student is looking at the group. The page updates itself
 * without a sign, so nobody would notice that the time is another one now (DEC-17).
 */
export function ChangeNotice({ details }: { details: string }) {
  const [first] = useState(details);
  return (
    <p role="status" className="font-medium empty:hidden">
      {details !== first && "This ride has just changed. Check the new details."}
    </p>
  );
}
