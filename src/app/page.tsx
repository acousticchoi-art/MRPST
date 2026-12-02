import {cookies} from "next/headers";
import {redirect} from "next/navigation";

export default async function IndexPage(){
  const locale = (await cookies()).get("mrpst_locale")?.value;
  redirect(locale === "ko" || locale === "en" ? `/${locale}` : "/my");
}
