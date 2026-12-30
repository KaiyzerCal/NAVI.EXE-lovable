// Until real payments are switched on, the published app runs on Stripe's test keys, where a
// well-known test card "pays" for free. Only the admin may use test checkout.
export async function testPaymentAllowed(db: any, env: string, userId: string): Promise<boolean> {
  if (env === "live") return true;
  const { data, error } = await db.rpc("is_admin", { _user_id: userId });
  if (error) console.error("[test-pay]", error.message);
  return data === true;
}
