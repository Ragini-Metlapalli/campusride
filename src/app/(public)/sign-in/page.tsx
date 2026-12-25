import type { Metadata } from "next";
import { AccountForm } from "@/components/account-form";
import { AccountPage } from "@/components/account-page";
import { SIGN_UP_PATH, pathAfterSignIn, withNext } from "@/rules/paths";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  const nextPath = pathAfterSignIn(next);

  return (
    <AccountPage
      title="Sign in"
      intro={next && "Please sign in to continue."}
      question="New here?"
      otherPage={{ path: next ? withNext(SIGN_UP_PATH, nextPath) : SIGN_UP_PATH, label: "Create an account" }}
    >
      <AccountForm kind="sign-in" nextPath={nextPath} />
    </AccountPage>
  );
}
