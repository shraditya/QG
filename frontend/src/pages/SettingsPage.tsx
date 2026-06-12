import { useState } from "react";
import MainLayout from "@/components/layout/MainLayout";
import PageHeader from "@/components/layout/PageHeader";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { getApiSettings, saveApiSettings, resetApiSettings, getDefaultApiSettings } from "@/lib/api-settings";

const SettingsPage = () => {
  const defaultApiBaseUrl = getDefaultApiSettings().baseUrl;
  const [apiBaseUrl, setApiBaseUrl] = useState(() => getApiSettings().baseUrl);
  const [darkMode, setDarkMode] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshInterval, setRefreshInterval] = useState(30);

  const handleSaveApiSettings = () => {
    saveApiSettings({ baseUrl: apiBaseUrl });
    toast.success("API settings saved successfully!");
  };

  const handleSaveAppSettings = () => {
    // In a real app, apply these settings
    toast.success("Application settings saved successfully!");
  };

  const handleResetSettings = () => {
    resetApiSettings();
    setApiBaseUrl(getDefaultApiSettings().baseUrl);
    setDarkMode(false);
    setAutoRefresh(true);
    setRefreshInterval(30);
    toast.success("Settings reset to defaults");
  };

  return (
    <MainLayout>
      <PageHeader
        title="Settings"
        description="Configure application settings and preferences."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>API Configuration</CardTitle>
            <CardDescription>
              Configure the connection to your Question Generation API.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="apiBaseUrl">API Base URL</Label>
              <Input
                id="apiBaseUrl"
                value={apiBaseUrl}
                onChange={(e) => setApiBaseUrl(e.target.value)}
                placeholder="http://localhost:5000"
              />
              <p className="text-xs text-muted-foreground">
                The base URL of your Question Generation API server.
              </p>
            </div>
            
            <Button onClick={handleSaveApiSettings}>
              Save API Settings
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Application Settings</CardTitle>
            <CardDescription>
              Configure application behavior and appearance.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label htmlFor="darkMode">Dark Mode</Label>
                <p className="text-xs text-muted-foreground">
                  Enable dark mode for better visibility in low-light environments.
                </p>
              </div>
              <Switch
                id="darkMode"
                checked={darkMode}
                onCheckedChange={setDarkMode}
              />
            </div>
            
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label htmlFor="autoRefresh">Auto Refresh</Label>
                <p className="text-xs text-muted-foreground">
                  Automatically refresh questions and data.
                </p>
              </div>
              <Switch
                id="autoRefresh"
                checked={autoRefresh}
                onCheckedChange={setAutoRefresh}
              />
            </div>
            
            {autoRefresh && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Refresh Interval: {refreshInterval} seconds</Label>
                </div>
                <Slider
                  value={[refreshInterval]}
                  min={5}
                  max={60}
                  step={5}
                  onValueChange={(value) => setRefreshInterval(value[0])}
                />
              </div>
            )}
            
            <div className="flex justify-between pt-4">
              <Button variant="outline" onClick={handleResetSettings}>
                Reset to Defaults
              </Button>
              <Button onClick={handleSaveAppSettings}>
                Save App Settings
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>About Question Generation App</CardTitle>
            <CardDescription>
              Information about this application.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <h3 className="font-medium">Version</h3>
              <p className="text-sm text-muted-foreground">1.0.0</p>
            </div>
            
            <div className="space-y-1">
              <h3 className="font-medium">Description</h3>
              <p className="text-sm text-muted-foreground">
                This application provides a user-friendly interface to generate, review, and manage multiple-choice questions.
                It connects to a Question Generation API that uses AI to create high-quality educational content.
              </p>
            </div>
            
            <div className="space-y-1">
              <h3 className="font-medium">Credits</h3>
              <p className="text-sm text-muted-foreground">
              Designed and Developed by C-DAC Patna.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
};

export default SettingsPage;
