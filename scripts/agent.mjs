import roles from "./roles.json" with { type: "json" };
const role = process.argv[2];
if (Object.hasOwn(roles, role)) {
  console.log(
    "Lies AGENTS.md. Rolle " +
      role +
      " / " +
      roles[role].join("\n") +
      "\nAufgabe: " +
      process.argv.slice(3).join(" "),
  );
} else {
  console.log("Rollen: " + Object.keys(roles).join(", "));
  if (role) process.exitCode = 1;
}
