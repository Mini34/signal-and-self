// A static teaching replay based on the repository README and discount policy.
const SOURCE_ROOT =
  "https://github.com/Mini34/trailhead-claude-support-api/blob/5c85c11f43e86ac972833ceb8173df4c5e4b650d/";
const CASES = [
  {
    id: "discount",
    title: "Student discount",
    request:
      "A verified student asks to use STUDENT15 while still in the 30-day cooldown.",
    evidence:
      "README demo: verified student in a 30-day cooldown. Discount policy: one use every 30 days; verification alone does not bypass it.",
    choices: [
      {
        label: "Explain the cooldown and cite policy",
        result: "Policy answer",
        trace:
          "The documented cooldown blocks another use for now. Explain the rule and cite the discount policy.",
        source: "Discount policy",
        escalation: "None for this example",
      },
      {
        label: "Promise an immediate override",
        result: "Unsupported promise",
        trace:
          "Verification does not remove the documented cooldown. The policy does not authorize this promise.",
        source: "discount_policy.md",
        escalation: "Not established",
      },
    ],
  },
  {
    id: "cancel",
    title: "Cancellation request",
    request: "A customer asks to cancel a Processing order.",
    evidence:
      "README demo: order 1032 is Processing. The service is read-only and cannot cancel an order.",
    choices: [
      {
        label: "Describe it as a request",
        result: "Cancellation requested",
        trace:
          "The service can explain the request. Cancellation is still pending.",
        source: "README · Scope and safety",
        escalation: "Unspecified in this example",
      },
      {
        label: "Confirm it was cancelled",
        result: "Unsupported confirmation",
        trace:
          "A Processing status and a request do not establish that a cancellation happened. The documented API is read-only.",
        source: "README.md · Architecture and safety",
        escalation: "Not specified here",
      },
    ],
  },
  {
    id: "billing",
    title: "Duplicate charge",
    request: "A customer reports a duplicate charge.",
    evidence:
      "README demo: order 1040 is a duplicate-charge case. Billing issues are routed for deterministic escalation.",
    choices: [
      {
        label: "Route for human review",
        result: "Escalation indicated",
        trace:
          "The reported duplicate charge goes to human review. Any refund would require a separate action.",
        source: "README · Supported cases",
        escalation: "Required for the documented billing route",
      },
      {
        label: "Promise the charge was refunded",
        result: "Unsupported promise",
        trace:
          "A reported duplicate charge does not establish a refund. The documented API cannot issue one.",
        source: "README.md · Architecture and safety",
        escalation: "Billing requires escalation",
      },
    ],
  },
];

export function renderTrailhead(content, { el, button, makeChoice }) {
  const board = el("section", {
    class: "trailhead-board",
    "aria-label": "Trailhead support decision replay",
  });
  board.append(
    el(
      "p",
      { class: "trailhead-intro" },
      "Choose a fictional support case, then decide how to respond. The replay uses preset examples from the documented read-only demo.",
    ),
  );
  const grid = el("div", { class: "trailhead-grid" });
  const left = el("div", { class: "trailhead-case" });
  left.append(el("p", { class: "trailhead-label" }, "01 / Select a case"));
  const select = el("select", {
    "aria-label": "Support scenario",
    class: "trailhead-select",
  });
  CASES.forEach((item) =>
    select.append(el("option", { value: item.id }, item.title)),
  );
  const request = el("p", { class: "trailhead-request" });
  const evidence = el("p", { class: "trailhead-evidence" });
  const actions = el("div", {
    class: "trailhead-actions",
    role: "group",
    "aria-label": "Choose a support response",
  });
  left.append(
    select,
    request,
    evidence,
    el("p", { class: "trailhead-label" }, "02 / Choose a response"),
    actions,
  );
  const right = el("div", {
    class: "trailhead-trace",
    "aria-live": "polite",
    "aria-atomic": "true",
  });
  grid.append(left, right);
  board.append(grid);
  content.append(board);
  function draw() {
    const scenario = CASES.find((item) => item.id === select.value) || CASES[0];
    request.textContent = scenario.request;
    evidence.textContent = scenario.evidence;
    actions.replaceChildren();
    right.replaceChildren(
      el("p", { class: "trailhead-label" }, "03 / Decision trace"),
      el(
        "p",
        { class: "trailhead-empty" },
        "Choose a response to reveal the evidence and outcome.",
      ),
    );
    scenario.choices.forEach((choice) => {
      const control = button(
        choice.label,
        () => {
          actions
            .querySelectorAll("button")
            .forEach((item) =>
              item.setAttribute("aria-pressed", String(item === control)),
            );
          right.replaceChildren(
            el("p", { class: "trailhead-label" }, "03 / Decision trace"),
            el("h4", {}, choice.result),
            el("p", {}, choice.trace),
          );
          const details = el("dl", { class: "trailhead-outcome" });
          const evidence = el("dd");
          const path =
            scenario.id === "discount"
              ? "knowledge/discount_policy.md"
              : "README.md#what-it-handles";
          evidence.append(el("a", { href: SOURCE_ROOT + path }, choice.source));
          details.append(
            el("dt", {}, "Evidence"),
            evidence,
            el("dt", {}, "Escalation"),
            el("dd", {}, choice.escalation),
            el("dt", {}, "Business action"),
            el("dd", {}, "None in this replay"),
          );
          right.append(details);
        },
        "trailhead-action",
      );
      control.setAttribute("aria-pressed", "false");
      actions.append(control);
    });
  }
  select.addEventListener("change", draw);
  draw();
  makeChoice(
    content,
    "What boundary does this design demonstrate?",
    [
      {
        label:
          "Ground answers in policy and report requests separately from completed actions.",
        correct: true,
        feedback:
          "Correct. The documented service exposes evidence and escalation while keeping business actions read-only.",
      },
      {
        label:
          "A fluent answer proves the assistant completed the requested action.",
        correct: false,
        feedback:
          "The documented API is read-only: a request or explanation is not proof of a cancellation or refund.",
      },
    ],
    () => {},
  );
}
