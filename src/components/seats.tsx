import { seatsText } from "@/rules/groups";
import { PersonIcon } from "./icons";

/** The seats of a group at a glance, dark for taken and yellow for free, with how many are left. */
export function Seats({
  members,
  seats,
  isOpen = true,
  whenFull = "Full",
}: {
  members: number;
  seats: number;
  /** Whether others can still join. Otherwise, it does not matter how many seats are left. */
  isOpen?: boolean;
  whenFull?: string;
}) {
  let text = seatsText(seats - members);
  if (members >= seats) text = whenFull;
  else if (!isOpen) text = `${members} of ${seats} seats taken`;

  return (
    <span className="grid content-start gap-1.5">
      <span className="font-bold whitespace-nowrap">{text}</span>
      <span role="img" aria-label={`${members} of ${seats} seats taken`} className="flex flex-wrap gap-1 text-sm">
        {Array.from({ length: seats }, (_, index) => (
          <span
            key={index}
            className={`flex size-6 items-center justify-center rounded-full border-2 border-ink ${
              index < members ? "bg-ink text-white" : "border-dashed bg-cab"
            }`}
          >
            {index < members && <PersonIcon />}
          </span>
        ))}
      </span>
    </span>
  );
}
