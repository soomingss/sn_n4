"use server";

import { redirect } from "next/navigation";
import { getCurrentSession } from "../../lib/auth";
import { getOrderAlertStatus, sendOrderAlertTest } from "../../lib/order-alerts";

export async function requestTestAlert(formData) {
  const session = await getCurrentSession();
  if (!session) redirect("/login?next=/admin/order-alerts");
  if (session.profile?.role !== "admin") redirect("/");
  if (formData.get("confirm") !== "yes" || !getOrderAlertStatus().testReady) {
    redirect("/admin/order-alerts?result=not-ready");
  }
  let accepted = false;
  try {
    accepted = (await sendOrderAlertTest()).accepted;
  } catch {
    // Do not log credentials, recipient numbers, or provider response bodies.
    accepted = false;
  }
  redirect("/admin/order-alerts?result=" + (accepted ? "accepted" : "failed"));
}
