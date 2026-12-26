import { redirect } from "next/navigation";

export default function AbuseRedirect() {
  redirect("/report-abuse");
}
