import ChatInputSection from "./ChatInputSection";
import CodeEditorSection from "./CodeEditorSection";
import GeneralSettingsSection from "./GeneralSettingsSection";
import NotificationsSection from './NotificationsSection';
import CompanionSection from './CompanionSection';
import GeneralWorkspaceSection from './GeneralWorkspaceSection';

type GeneralSectionsProps = {
  title: string;
};

export default function GeneralSections({ title: _title }: GeneralSectionsProps) {
  return (
    <div className="general-page-content">
      <GeneralSettingsSection />
      <ChatInputSection />
      <GeneralWorkspaceSection />
      <NotificationsSection />
      <CompanionSection />
      <CodeEditorSection />
    </div>
  );
}
