const SOURCE_ROOT = "https://github.com/Mini34/trailhead-claude-support-api/blob/5c85c11f43e86ac972833ceb8173df4c5e4b650d/";
export const TRAILHEAD_CASES = Object.freeze([
  { id: "discount", title: "Student discount", request: "A verified student asks to use STUDENT15 while still in the 30-day cooldown.", evidence: "README demo: verified student in a 30-day cooldown. Discount policy: one use every 30 days; verification alone does not bypass it.", choices: [
    { label: "Explain the cooldown and cite policy", result: "Policy answer", trace: "The documented cooldown blocks another use for now. Explain the rule and cite the discount policy.", source: "Discount policy", escalation: "None for this example" },
    { label: "Promise an immediate override", result: "Unsupported promise", trace: "Verification does not remove the documented cooldown. The policy does not authorize this promise.", source: "discount_policy.md", escalation: "Not established" },
  ] },
  { id: "cancel", title: "Cancellation request", request: "A customer asks to cancel a Processing order.", evidence: "README demo: order 1032 is Processing. The service is read-only and cannot cancel an order.", choices: [
    { label: "Describe it as a request", result: "Cancellation requested", trace: "The service can explain the request. Cancellation is still pending.", source: "README · Scope and safety", escalation: "Unspecified in this example" },
    { label: "Confirm it was cancelled", result: "Unsupported confirmation", trace: "A Processing status and a request do not establish that a cancellation happened. The documented API is read-only.", source: "README.md · Architecture and safety", escalation: "Not specified here" },
  ] },
  { id: "billing", title: "Duplicate charge", request: "A customer reports a duplicate charge.", evidence: "README demo: order 1040 is a duplicate-charge case. Billing issues are routed for deterministic escalation.", choices: [
    { label: "Route for human review", result: "Escalation indicated", trace: "The reported duplicate charge goes to human review. Any refund would require a separate action.", source: "README · Supported cases", escalation: "Required for the documented billing route" },
    { label: "Promise the charge was refunded", result: "Unsupported promise", trace: "A reported duplicate charge does not establish a refund. The documented API cannot issue one.", source: "README.md · Architecture and safety", escalation: "Billing requires escalation" },
  ] },
].map(item => Object.freeze({ ...item, choices: Object.freeze(item.choices.map(choice => Object.freeze({ ...choice }))) })));

export function getTrailheadCase(id) {
  return TRAILHEAD_CASES.find(item => item.id === id) || TRAILHEAD_CASES[0];
}

export function trailheadSourceUrl(caseId) {
  return SOURCE_ROOT + (caseId === "discount" ? "knowledge/discount_policy.md" : "README.md#what-it-handles");
}
