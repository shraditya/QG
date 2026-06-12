import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { 
  BookOpen, 
  FileText, 
  Home, 
  ListChecks, 
  FilePlus, 
  Settings, 
  BarChart3,
  Menu,
  X,
  Download,
  GraduationCap
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

interface SidebarItem {
  title: string;
  icon: React.ElementType;
  path: string;
}

const sidebarItems: SidebarItem[] = [
  {
    title: "Dashboard",
    icon: Home,
    path: "/"
  },
  {
    title: "Generate",
    icon: FilePlus,
    path: "/generate"
  },
  {
    title: "Tags",
    icon: Settings,
    path: "/tagging-marks"
  },
  {
    title: "Review",
    icon: ListChecks,
    path: "/review"
  },
  {
    title: "Assignments",
    icon: GraduationCap,
    path: "/assignments"
  },
  {
    title: "Question Library",
    icon: BookOpen,
    path: "/library"
  },
  {
    title: "Export",
    icon: Download,
    path: "/export"
  },
  {
    title: "Documents",
    icon: FileText,
    path: "/documents"
  },
  {
    title: "Audit Logs",
    icon: BarChart3,
    path: "/audit-logs"
  },
  {
    title: "Settings",
    icon: Settings,
    path: "/settings"
  }  
];

const Sidebar = () => {
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);

  const toggleSidebar = () => {
    setCollapsed(!collapsed);
  };
  
  return (
    <>
      <div className="md:hidden fixed top-4 left-4 z-50">
        <Button 
          variant="outline" 
          size="icon" 
          onClick={toggleSidebar}
          className="bg-white shadow-md"
        >
          <Menu className="h-5 w-5" />
        </Button>
      </div>
      
      <aside className={cn(
        "fixed inset-y-0 left-0 z-40 w-64 transform transition-transform duration-300 ease-in-out",
        "bg-sidebar border-r border-sidebar-border flex flex-col h-screen",
        collapsed ? "-translate-x-full" : "translate-x-0",
        "md:translate-x-0"
      )}>
        <div className="flex items-center justify-between h-16 px-4 border-b border-sidebar-border">
          <Link to="/" className="flex items-center space-x-2">
            <div className="h-8 w-8 rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center">
              <BookOpen className="h-5 w-5 text-white" />
            </div>
            <span className="text-xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-purple-600 to-indigo-600">
              Question Gen
            </span>
          </Link>
          <Button 
            variant="ghost" 
            size="icon" 
            onClick={toggleSidebar}
            className="md:hidden"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>
        
        <nav className="flex-1 py-4 px-3 overflow-y-auto">
          <ul className="space-y-1">
            {sidebarItems.map((item) => (
              <li key={item.path}>
                <Link
                  to={item.path}
                  className={cn(
                    "flex items-center space-x-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                    location.pathname === item.path
                      ? "bg-sidebar-accent text-sidebar-primary"
                      : "text-sidebar-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-primary"
                  )}
                >
                  <item.icon className="h-5 w-5" />
                  <span>{item.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        
        <div className="p-4 border-t border-sidebar-border">
          <div className="flex items-center space-x-3 px-3 py-2 rounded-md bg-gradient-to-r from-purple-500/10 to-indigo-500/10">
            <div className="flex-shrink-0 h-8 w-8 rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center">
              <span className="text-white text-xs font-medium">QG</span>
            </div>
            <div>
              <p className="text-sm font-medium">Question Generator</p>
              <p className="text-xs text-sidebar-foreground/70">v1.0.0</p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
