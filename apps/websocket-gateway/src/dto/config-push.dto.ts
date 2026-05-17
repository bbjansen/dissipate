export interface ConfigPushDto {
  event: 'config_push';
  config_type: 'selectors';
  platform: string;
  version: number;
  selectors: {
    feed_container: string;
    post_item: string;
    author_handle: string;
    post_text: string;
    post_timestamp: string;
    engagement_counts?: string;
    [key: string]: string | undefined;
  };
  effective_from: string;
  changelog: string;
}
