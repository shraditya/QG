
import { cn } from "@/lib/utils";

interface PageHeaderProps {
  title: string;
  description?: string;
  className?: string;
  children?: React.ReactNode;
}

const PageHeader = ({ 
  title, 
  description, 
  className, 
  children 
}: PageHeaderProps) => {
  return (
    <div className={cn(
      "flex flex-col md:flex-row items-start md:items-center justify-between mb-6 pb-4 border-b",
      className
    )}>
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {description && (
          <p className="text-sm text-muted-foreground mt-1">{description}</p>
        )}
      </div>
      {children && (
        <div className="mt-4 md:mt-0 flex-shrink-0">
          {children}
        </div>
      )}
    </div>
  );
};

export default PageHeader;
