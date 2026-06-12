import { cn } from "@/lib/utils";
import Sidebar from "./Sidebar";
import { GenerationStatusBanner } from "@/components/generation/GenerationStatusBanner";

interface MainLayoutProps {
  children: React.ReactNode;
  className?: string;
}

const MainLayout = ({ children, className }: MainLayoutProps) => {
  return (
    <div className="min-h-screen bg-background">
      <GenerationStatusBanner />
      <Sidebar />
      <main className={cn(
        "ml-0 md:ml-64 p-4 md:p-6",
        className
      )}>
        <div className="max-w-7xl mx-auto">
          {children}
        </div>
      </main>
    </div>
  );
};

export default MainLayout;
