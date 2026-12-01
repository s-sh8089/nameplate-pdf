import NameplateTool from "@/components/NameplateTool";
import PassphraseGate from "@/components/PassphraseGate";

export default function Home() {
  return (
    <PassphraseGate>
      <NameplateTool />
    </PassphraseGate>
  );
}
