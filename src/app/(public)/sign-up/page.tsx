import type { Metadata } from "next";
import { AccountForm } from "@/components/account-form";
import { AccountPage } from "@/components/account-page";
import { SIGN_IN_PATH, pathAfterSignIn, withNext } from "@/rules/paths";

export const metadata: Metadata = { title: "Sign up" };

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  const nextPath = pathAfterSignIn(next);

  return (
    <AccountPage
      title="Create your account"
      intro="This is a demo, so accounts are deleted from time to time."
      question="Already have an account?"
      otherPage={{ path: next ? withNext(SIGN_IN_PATH, nextPath) : SIGN_IN_PATH, label: "Sign in" }}
    >
      <AccountForm kind="sign-up" nextPath={nextPath} />
    </AccountPage>
  );
}
