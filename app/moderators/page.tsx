"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function ModeratorsRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/account-roles");
  }, [router]);

  return null;
}
